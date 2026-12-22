import {currentIdentity} from '@/lib/auth';
import {serveWindyHub} from '@/lib/windyhub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: {params: Promise<{file?: string[]}>}) {
  const {file = []} = await context.params;
  // Authorize each request, including imports, data downloads and the revision check.
  return serveWindyHub(await currentIdentity(), file, process.env.WINDYHUB_RELEASE_DIR);
}
