"use client";

import { useState } from "react";
import { Search as SearchIcon, Brain as BrainIcon } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { motion, AnimatePresence } from "motion/react";
import type { OurMessageAnnotation } from "~/system-context";
import { SourcesDisplay } from "~/components/sources-display";

export const ReasoningSteps = ({
  annotations,
}: {
  annotations: OurMessageAnnotation[];
}) => {
  const [openStep, setOpenStep] = useState<number | null>(null);

  if (annotations.length === 0) return null;

  return (
    <div className="mb-4 w-full">
      <ul className="space-y-1">
        <AnimatePresence mode="popLayout">
          {annotations.map((annotation, index) => {
            // Handle different annotation types
            if (annotation.type === "SOURCES") {
              return (
                <SourcesDisplay
                  key={`sources-${annotation.query}-${index}`}
                  query={annotation.query}
                  sources={annotation.sources}
                  index={index}
                />
              );
            }

            if (annotation.type === "USAGE") {
              // Skip usage annotations in reasoning steps - they're displayed elsewhere
              return null;
            }

            // Handle action annotations
            const isOpen = openStep === index;
            const isFirst = index === 0;
            
            return (
              <motion.li
                key={`action-${index}-${annotation.action?.title || 'unknown'}`}
                className="relative"
                initial={{ 
                  opacity: 0, 
                  y: isFirst ? 0 : -10 
                }}
                animate={{ 
                  opacity: 1, 
                  y: 0 
                }}
                exit={{ 
                  opacity: 0, 
                  y: -10 
                }}
                transition={{ 
                  duration: 0.3, 
                  ease: "easeOut",
                  delay: isFirst ? 0 : index * 0.1
                }}
              >
                <button
                  onClick={() => setOpenStep(isOpen ? null : index)}
                  className={`min-w-34 flex w-full flex-shrink-0 items-center rounded px-2 py-1 text-left text-sm transition-colors ${
                    annotation.action.type === "answer"
                      ? isOpen
                        ? "bg-green-900/30 text-green-200"
                        : "text-green-400 hover:bg-green-900/20 hover:text-green-300"
                      : isOpen
                      ? "bg-gray-700 text-gray-200"
                      : "text-gray-400 hover:bg-gray-800 hover:text-gray-300"
                  }`}
                >
                  <motion.span
                    className={`z-10 mr-3 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${
                      annotation.action.type === "answer"
                        ? "border-green-400 bg-green-500/20 text-green-400"
                        : isOpen
                        ? "border-blue-400 bg-blue-500/20 text-blue-400"
                        : "border-gray-500 bg-gray-800 text-gray-300"
                    }`}
                    initial={{ scale: 0.8 }}
                    animate={{ scale: 1 }}
                    transition={{ 
                      duration: 0.2, 
                      delay: isFirst ? 0.1 : (index * 0.1) + 0.1 
                    }}
                  >
                    {annotation.action.type === "answer" ? "✓" : index + 1}
                  </motion.span>
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ 
                      duration: 0.3, 
                      delay: isFirst ? 0.2 : (index * 0.1) + 0.2 
                    }}
                  >
                    {annotation.action.title}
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
                          className="text-sm italic text-gray-400"
                        >
                          <ReactMarkdown>{annotation.action.reasoningText}</ReactMarkdown>
                        </motion.div>
                        
                        {annotation.action.feedback && (
                          <motion.div
                            initial={{ opacity: 0, y: -5 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2, delay: 0.15 }}
                            className="mt-3 rounded-md border border-gray-700 bg-gray-800/50 p-2 text-sm text-gray-300"
                          >
                            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                              Evaluation Feedback
                            </div>
                            <ReactMarkdown>{annotation.action.feedback}</ReactMarkdown>
                          </motion.div>
                        )}
                        
                        {annotation.action.type === "continue" && (
                          <motion.div
                            initial={{ opacity: 0, y: -5 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2, delay: 0.25 }}
                            className="mt-2 flex items-center gap-2 text-sm text-gray-400"
                          >
                            {annotation.action.title.toLowerCase().includes("thinking") ? (
                              <BrainIcon className="size-4" />
                            ) : (
                              <SearchIcon className="size-4" />
                            )}
                            <span>
                              {annotation.action.title.toLowerCase().includes("thinking") 
                                ? "Breaking down your question to find the best approach"
                                : "Searching through multiple sources to get you complete info"
                              }
                            </span>
                          </motion.div>
                        )}
                        
                        
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </div>
  );
};