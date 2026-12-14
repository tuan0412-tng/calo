/** Điểm vào trên Supabase Edge Function. File này được đóng gói thành supabase/functions/calo-mcp/index.ts */
import { route } from './edge';

declare const Deno: {
  env: { get(k: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};

Deno.serve((req) =>
  route(req, {
    url: Deno.env.get('SUPABASE_URL') ?? '',
    key: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    token: Deno.env.get('CALO_MCP_TOKEN') ?? '',
    userId: Deno.env.get('CALO_USER_ID') ?? '',
  }),
);
