import type { UIMessage } from "ai";

export const ciData: { input: UIMessage[]; expected: string }[] = [
  {
    input: [
      {
        id: "3",
        role: "user",
        parts: [{ type: "text", text: "What are the latest developments in AI research from 2024?" }],
      },
    ],
    expected: `Key AI research developments in 2024 include:
- Large Language Model advancements with improved reasoning capabilities
- Multimodal AI systems combining text, image, and audio processing
- Breakthrough progress in AI agent frameworks and autonomous systems
- Significant improvements in AI safety and alignment research
- Advances in efficient model training and deployment techniques
- Progress in AI for scientific discovery and drug development
- Development of more sophisticated AI evaluation frameworks`,
  },
  {
    input: [
      {
        id: "4",
        role: "user",
        parts: [{ type: "text", text: "How does React Server Components work?" }],
      },
    ],
    expected: `React Server Components (RSC) allow components to render on the server and send their output to the client as a serialized format. Key aspects include:
- Server-side rendering without hydration for server components
- Automatic code splitting and reduced bundle sizes
- Direct access to server-side resources like databases and APIs
- Seamless integration with client components
- Zero JavaScript bundle impact for server-only code
- Streaming support for progressive page loading`,
  },
  {
    input: [
      {
        id: "5",
        role: "user",
        parts: [{ type: "text", text: "What are the performance improvements in Node.js 20?" }],
      },
    ],
    expected: `Node.js 20 performance improvements include:
- V8 engine updates with faster JavaScript execution
- Improved startup time and memory usage
- Enhanced module loading and resolution performance
- Better garbage collection and memory management
- Optimized file system operations
- Faster HTTP/2 and HTTP/3 implementations
- Performance improvements in crypto operations`,
  },
];
