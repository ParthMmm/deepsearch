/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */

import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { UIMessage } from "ai";
import { useState, useEffect } from "react";
import React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
import { ReasoningSteps } from "~/components/reasoning-steps";
import type { OurMessageAnnotation } from "~/system-context";
import { InlineBadge } from "~/components/ui/badge";

export type MessagePart = NonNullable<UIMessage["parts"]>[number];

interface SearchResult {
  title: string;
  link: string;
  snippet: string;
}

interface ToolInvocationArgs {
  query: string;
}

interface ToolInvocation {
  toolName: string;
  args: ToolInvocationArgs;
  result?: SearchResult[];
  state: "partial-call" | "call" | "result";
}

interface ChatMessageProps {
  message: UIMessage;
  userName: string;
}

// Enhanced footnote component
const EnhancedFootnote = ({ href }: { href: string }) => {
  try {
    const url = new URL(href);
    const hostname = url.hostname.replace(/^www\./, '');
    const favicon = `https://www.google.com/s2/favicons?domain=${url.hostname}&sz=32`;
    
    return (
      <a 
        href={href} 
        target="_blank" 
        rel="noopener noreferrer" 
        className="inline-block hover:opacity-80 transition-opacity"
      >
        <InlineBadge variant="secondary" className="flex items-center gap-1.5 text-xs">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img 
            src={favicon} 
            alt="" 
            className="w-3 h-3 flex-shrink-0"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
          <span>{hostname}</span>
        </InlineBadge>
      </a>
    );
  } catch {
    // Fallback for invalid URLs
    return (
      <a 
        href={href} 
        target="_blank" 
        rel="noopener noreferrer" 
        className="text-blue-400 hover:text-blue-300 underline transition-colors text-xs"
      >
        {href}
      </a>
    );
  }
};

const components: Components = {
  // Override default elements with custom styling
  p: ({ children, ...props }) => {
    // Check if this is a footnote definition paragraph
    if (typeof children === 'string') {
      const footnoteRegex = /^\[\^\d+\]:/;
      if (footnoteRegex.exec(children)) {
        // This is a footnote definition, enhance it
        const detailRegex = /^(\[\^\d+\]):\s*(.+)$/;
        const match = detailRegex.exec(children);
        if (match) {
          const [, footnoteId, url] = match;
          if (url) {
          return (
            <p className="mb-2 first:mt-0 last:mb-0" {...props}>
              <span className="text-blue-400 font-medium">{footnoteId}</span>
              <span className="ml-2">
                <EnhancedFootnote href={url.trim()} />
              </span>
            </p>
          );
          }
        }
      }
    }
    
    // Check if this paragraph is inside a footnote list item
    // If so, use a span to avoid nested paragraph tags
    const isInFootnoteContext = React.Children.toArray(children).some(child =>
      React.isValidElement(child) && 
      (child.type === 'a' || (child.type === EnhancedFootnote))
    );
    
    if (isInFootnoteContext) {
      return <span className="block mb-4 first:mt-0 last:mb-0" {...props}>{children}</span>;
    }
    
    return <p className="mb-4 first:mt-0 last:mb-0" {...props}>{children}</p>;
  },
  ul: ({ children }) => <ul className="mb-4 list-disc pl-4">{children}</ul>,
  ol: ({ children, ...props }) => {
    // Just render normally - CSS will handle the footnotes styling
    return <ol className="mb-4 list-decimal pl-4" {...props}>{children}</ol>;
  },
  li: ({ children, ...props }) => {
    // Filter out non-functional footnote attributes
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const {
      'data-footnote-backref': backref,
      'data-footnote-ref': ref,
      'data-footnote': footnote,
      ...cleanProps
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } = props as any;
    
    // Ignore unused footnote attributes
    void backref;
    void ref;
    void footnote;

    // Check if this li contains a footnote link (for grid layout styling)
    const hasFootnoteLink = React.Children.toArray(children).some(child =>
      React.isValidElement(child) && 
      child.type === 'a' &&
      typeof child.props.href === 'string' &&
      child.props.href.startsWith('http')
    );

    if (hasFootnoteLink) {
      // This is a footnote item in the grid - use li but remove default list styling
      return (
        <li className="flex items-start gap-2 list-none" {...cleanProps}>
          {children}
        </li>
      );
    }
    
    // Regular list item
    return <li className="mb-1" {...cleanProps}>{children}</li>;
  },
  code: ({ className, children, ...props }) => (
    <code className={`${className ?? ""}`} {...props}>
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="mb-4 overflow-x-auto rounded-lg bg-gray-700 p-4">
      {children}
    </pre>
  ),
  a: ({ children, href, ...props }) => {
    // Check if this is in a footnotes section (check if href is a simple URL)
    if (href && typeof href === 'string') {
      const urlRegex = /^https?:\/\//;
      if (urlRegex.exec(href)) {
      // Check if this link contains mostly URL text (indicating it's a footnote)
      const childText = typeof children === 'string' ? children : '';
      const httpRegex = /https?:\/\//;
      if (httpRegex.exec(href) && childText.length > 20) {
        return <EnhancedFootnote href={href} />;
      }
      }
    }
    
    // Filter out non-functional footnote attributes
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const {
      'data-footnote-backref': backref,
      'data-footnote-ref': ref,
      'data-footnote': footnote,
      ...cleanProps
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } = props as any;
    
    // Ignore unused footnote attributes
    void backref;
    void ref;
    void footnote;
    
    return (
      <a
        className="text-blue-400 underline hover:text-blue-300"
        target="_blank"
        rel="noopener noreferrer"
        href={href}
        {...cleanProps}
      >
        {children}
      </a>
    );
  },
  // Support for footnotes
  section: ({ children, ...props }) => {
    // Check if this is a footnotes section
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-member-access
    const dataFootnotes = (props as any)['data-footnotes'];
    if (dataFootnotes === true) {
      // Filter out non-functional footnote attributes
      const {
        'data-footnotes': _footnotes,
        'data-footnote-backref': _backref,
        'data-footnote-ref': _ref,
        ...cleanProps
      } = props as any;
      
      return (
        <section className="mt-8 border-t border-gray-700 pt-4 text-sm" {...cleanProps}>
          <h2 className="mb-4 text-xs font-semibold text-gray-500 uppercase">References</h2>
          <div className="footnotes-grid">
            {children}
          </div>
        </section>
      );
    }
    return <section {...props}>{children}</section>;
  },
  sup: ({ children }) => (
    <sup className="text-xs text-blue-400">{children}</sup>
  ),
};

const Markdown = ({ children }: { children: string }) => {
  return (
    <ReactMarkdown 
      components={components}
      remarkPlugins={[remarkGfm]}
    >
      {children}
    </ReactMarkdown>
  );
};

const ToolInvocationResult = ({ toolInvocation, index }: { toolInvocation: ToolInvocation; index: string }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  
  return (
    <motion.div
      key={index}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="mb-4 rounded-lg bg-gray-700 p-3"
    >
      <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
        <CollapsibleTrigger className="flex w-full items-center gap-2 hover:bg-gray-600 rounded p-2 -m-2 transition-colors">
          <div className="h-2 w-2 rounded-full bg-green-400"></div>
          <span className="text-sm text-gray-400">
            {toolInvocation.toolName}
          </span>
          <motion.span
            animate={{ rotate: isExpanded ? 90 : 0 }}
            transition={{ duration: 0.2 }}
            className="text-xs text-gray-500 ml-auto"
          >
            ▶
          </motion.span>
        </CollapsibleTrigger>
        
        <div className="mt-2 text-sm text-gray-300">
          Query: {toolInvocation.args.query}
        </div>
        <div className="mt-2 text-xs text-gray-400">
          Found {toolInvocation.result ? toolInvocation.result.length : 0} results
        </div>
        
        <CollapsibleContent className="overflow-hidden">
          <AnimatePresence>
            {isExpanded && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3, ease: "easeInOut" }}
                className="mt-3 space-y-2 border-t border-gray-600 pt-3"
              >
                <AnimatePresence>
                  {toolInvocation.result?.map((result: SearchResult, resultIndex: number) => (
                    <motion.div
                      key={`${result.link}-${resultIndex}`}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.2, delay: isExpanded ? resultIndex * 0.05 : 0 }}
                      className="rounded bg-gray-800 p-3 hover:bg-gray-750 transition-colors"
                    >
                      <div className="flex items-start gap-2">
                        <span className="text-xs text-gray-500 mt-1">
                          {resultIndex + 1}.
                        </span>
                        <div className="flex-1">
                          <a
                            href={result.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-400 hover:text-blue-300 text-sm font-medium underline transition-colors"
                          >
                            {result.title}
                          </a>
                          <p className="text-xs text-gray-400 mt-1 line-clamp-2">
                            {result.snippet}
                          </p>
                          <p className="text-xs text-gray-500 mt-1 break-all">
                            {result.link}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </CollapsibleContent>
      </Collapsible>
    </motion.div>
  );
};

const renderMessagePart = (part: MessagePart) => {
  switch (part.type) {
    case "text":
      return <Markdown>{part.text}</Markdown>;
    
    case "tool-invocation":
      // TODO: Update tool invocation handling for AI SDK v5
      // The tool invocation structure has changed in v5
      return (
        <div className="mb-4 rounded-lg bg-gray-700 p-3">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 animate-spin rounded-full bg-blue-400"></div>
            <span className="text-sm text-gray-400">
              Tool invocation (v5 format not implemented)
            </span>
          </div>
        </div>
      );
    
    default:
      return null;
  }
};

export const ChatMessage = ({ message, userName }: ChatMessageProps) => {
  const isAI = message.role === "assistant";

  // Extract annotations from data parts for AI messages
  const annotations = isAI 
    ? (message.parts?.filter(part => part.type === "data-annotation").map(part => 
        // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-return
        (part as any).data
      ) ?? [])
    : [];

  // Add CSS for footnotes grid layout
  useEffect(() => {
    if (!document.getElementById('footnotes-grid-styles')) {
      const style = document.createElement('style');
      style.id = 'footnotes-grid-styles';
      style.textContent = `
        .footnotes-grid ol {
          display: flex !important;
          flex-wrap: wrap !important;
          gap: 0.75rem !important;
          list-style: none !important;
          padding: 0 !important;
          margin-bottom: 1rem !important;
        }
        
        .footnotes-grid ol li {
          display: flex !important;
          align-items: flex-start !important;
          gap: 0.5rem !important;
          margin: 0 !important;
          counter-increment: list-item !important;
          flex: 1 1 300px !important;
          min-width: 300px !important;
        }
        
        .footnotes-grid ol li::before {
          content: counter(list-item) "." !important;
          font-weight: 500 !important;
          color: #9ca3af !important;
          min-width: 1.5rem !important;
          flex-shrink: 0 !important;
        }
        
        @media (max-width: 768px) {
          .footnotes-grid ol li {
            flex: 1 1 100% !important;
            min-width: 100% !important;
          }
        }
      `;
      document.head.appendChild(style);
    }
  }, []);

  return (
    <div className="mb-6">
      <div
        className={`rounded-lg p-4 ${
          isAI ? "bg-gray-800 text-gray-300" : "bg-gray-900 text-gray-300"
        }`}
      >
        <p className="mb-2 text-sm font-semibold text-gray-400">
          {isAI ? "AI" : userName}
        </p>

        {/* Show reasoning steps for AI messages */}
        {isAI && <ReasoningSteps annotations={annotations} />}

        <div className="prose prose-invert max-w-none break-words">
          {message.parts?.map((part, index) => {
            const partKey = `${message.id}-part-${index}-${part.type}`;
            return <React.Fragment key={partKey}>{renderMessagePart(part)}</React.Fragment>;
          })}
        </div>

        {/* Show usage information for AI messages */}
        {isAI && (() => {
          const usageAnnotation = annotations.find(ann => ann.type === "USAGE");
          if (usageAnnotation) {
            return (
              <div className="mt-3 pt-2 border-t border-gray-700">
                <div className="text-xs text-gray-500">
                  Tokens: {usageAnnotation.totalTokens.toLocaleString()}
                </div>
              </div>
            );
          }
          return null;
        })()}
      </div>
    </div>
  );
};
