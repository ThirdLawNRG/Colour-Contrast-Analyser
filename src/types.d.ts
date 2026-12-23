declare module 'color-namer' {
  type Hit = { name: string; hex: string; distance: number };
  export default function namer(c: string, o?: { pick?: string[]; omit?: string[] }): Record<string, Hit[]>;
}
interface Window {
  claude?: { use(name: string): Promise<any>; hot?: any };
  EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> };
}
declare module '*?inline' { const s: string; export default s; }
