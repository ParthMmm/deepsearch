import type { UIMessage } from "ai";

export const regressionData: { input: UIMessage[]; expected: string }[] = [
  {
    input: [
      {
        id: "6",
        role: "user",
        parts: [{ type: "text", text: "What is the current state of Web Assembly adoption?" }],
      },
    ],
    expected: `WebAssembly (WASM) adoption has grown significantly with:
- Major browser support across Chrome, Firefox, Safari, and Edge
- Growing use in web applications for performance-critical tasks
- Adoption by major companies like Google, Mozilla, and Microsoft
- Integration with popular frameworks and development tools
- Expanding ecosystem of WASM-compatible languages and runtimes
- Use cases spanning gaming, image processing, cryptography, and scientific computing`,
  },
  {
    input: [
      {
        id: "7",
        role: "user",
        parts: [{ type: "text", text: "What are the security best practices for modern web applications?" }],
      },
    ],
    expected: `Modern web application security best practices include:
- Content Security Policy (CSP) implementation
- HTTPS enforcement and secure transport protocols
- Input validation and sanitization
- Authentication and authorization frameworks
- SQL injection and XSS prevention
- Secure session management
- Regular security auditing and vulnerability assessments
- Dependency management and security updates`,
  },
  {
    input: [
      {
        id: "8",
        role: "user",
        parts: [{ type: "text", text: "How do you implement authentication in Next.js 15?" }],
      },
    ],
    expected: `Next.js 15 authentication implementation typically involves:
- NextAuth.js integration with multiple providers
- Server Actions for authentication flows
- Middleware for route protection
- Session management with JWT or database sessions
- OAuth integration with providers like Google, GitHub, Discord
- Custom authentication with credentials
- Role-based access control (RBAC)
- Secure cookie handling and CSRF protection`,
  },
  {
    input: [
      {
        id: "9",
        role: "user",
        parts: [{ type: "text", text: "What are the key differences between React and Vue.js?" }],
      },
    ],
    expected: `Key differences between React and Vue.js include:
- Learning curve: Vue has a gentler learning curve than React
- Template syntax: Vue uses template-based syntax, React uses JSX
- State management: React uses hooks/context, Vue has built-in reactivity
- Component architecture: Both use component-based architecture differently
- Performance: Both offer excellent performance with different optimization approaches
- Ecosystem: React has larger ecosystem, Vue has more integrated solutions
- Developer experience: Vue provides more built-in features, React is more flexible`,
  },
  {
    input: [
      {
        id: "10",
        role: "user",
        parts: [{ type: "text", text: "What are the latest trends in frontend development for 2025?" }],
      },
    ],
    expected: `Frontend development trends for 2025 include:
- Server Components and streaming architectures
- Edge computing and distributed rendering
- AI-powered development tools and code generation
- Web Assembly for performance-critical applications
- Micro-frontends and modular architectures
- Progressive Web Apps with advanced capabilities
- Enhanced developer experience with better tooling
- Sustainability and performance optimization focus`,
  },
];