// react-dom ships without types in this project; only tests use its server renderer.
declare module 'react-dom/server' {
  import type { ReactNode } from 'react';
  export function renderToString(element: ReactNode): string;
}
