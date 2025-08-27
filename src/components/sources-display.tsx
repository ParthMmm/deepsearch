"use client";

import { useState } from "react";
import { ExternalLink, Folder } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { Source } from "~/system-context";

interface SourcesDisplayProps {
  query: string;
  sources: Source[];
  index: number;
}

export const SourcesDisplay = ({ query, sources, index }: SourcesDisplayProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <motion.li
      key={`sources-${query}-${index}`}
      className="relative"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut", delay: index * 0.1 }}
    >
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`min-w-34 flex w-full flex-shrink-0 items-center rounded px-2 py-1 text-left text-sm transition-colors ${
          isOpen
            ? "bg-blue-900/30 text-blue-200"
            : "text-blue-400 hover:bg-blue-900/20 hover:text-blue-300"
        }`}
      >
        <motion.span
          className={`z-10 mr-3 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${
            isOpen
              ? "border-blue-400 bg-blue-500/20 text-blue-400"
              : "border-blue-500 bg-blue-800 text-blue-300"
          }`}
          initial={{ scale: 0.8 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.2, delay: (index * 0.1) + 0.1 }}
        >
          <Folder className="size-3" />
        </motion.span>
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: (index * 0.1) + 0.2 }}
        >
          Found {sources.length} sources for &ldquo;{query}&rdquo;
        </motion.span>
      </button>
      
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="mt-1 overflow-hidden"
          >
            <div className="px-2 py-1">
              <motion.div
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: 0.1 }}
                className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
              >
                {sources.map((source, sourceIndex) => (
                  <motion.div
                    key={`${source.url}-${sourceIndex}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ 
                      duration: 0.2, 
                      delay: 0.1 + (sourceIndex * 0.05) 
                    }}
                    className="rounded-lg border border-gray-700 bg-gray-800/50 p-3 hover:bg-gray-800/70 transition-colors"
                  >
                    <div className="flex items-start gap-2">
                      {source.favicon && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={source.favicon}
                          alt=""
                          className="size-4 mt-0.5 flex-shrink-0"
                          onError={(e) => {
                            // Hide favicon if it fails to load
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-medium text-blue-400 hover:text-blue-300 transition-colors line-clamp-2 break-words"
                        >
                          {source.title}
                        </a>
                        <p className="mt-1 text-xs text-gray-400 line-clamp-2">
                          {source.snippet}
                        </p>
                        <div className="mt-1 flex items-center gap-1">
                          <ExternalLink className="size-3 text-gray-500" />
                          <span className="text-xs text-gray-500 truncate">
                            {new URL(source.url).hostname}
                          </span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
};