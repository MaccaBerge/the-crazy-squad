// The little of Cloudflare that worker.ts uses.
declare module 'cloudflare:workers' {
  export class DurableObject<Env = unknown> {
    constructor(ctx: DurableObject['ctx'], env: Env);
    ctx: { storage: { sql: { exec(sql: string, ...values: (string | number | null | ArrayBuffer)[]): { toArray(): Record<string, any>[] } }; transactionSync<T>(work: () => T): T } };
    env: Env;
  }
}
