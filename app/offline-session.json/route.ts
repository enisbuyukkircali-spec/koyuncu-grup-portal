// The previous root worker checks this URL before serving its cached home page.
// A different owner clears the legacy cache and forwards the original navigation.
// 401/403 would instead redirect a valid group session to the old login route.
export function GET() {
  return Response.json({owner: null}, {headers: {'Cache-Control': 'private, no-store'}});
}
