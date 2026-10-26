import { createFileRoute } from '@tanstack/react-router';

import { SessionScreen } from '@/components/pages/map/session/session-screen';

export const Route = createFileRoute('/_protected/session-screen/$sessionId')({
  ssr: false,
  component: ScreenPage,
});
function ScreenPage() {
  const { sessionId } = Route.useParams();
  return <SessionScreen key={sessionId} sessionId={sessionId} />;
}
