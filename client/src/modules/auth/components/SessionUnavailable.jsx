import { ErrorState } from '@core/ui';
import { LogoMark } from '@core/brand/Logo.jsx';

/**
 * Shown when the session check keeps failing for a reason other than "not signed in" (rate limit, server down, offline).
 * The visitor may well be signed in, so we never send them to /login for this: they retry instead.
 */
export default function SessionUnavailable({ message, onRetry }) {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 'var(--nc-space-6) var(--nc-space-4)',
        background: 'var(--nc-bg)',
      }}
    >
      <div
        style={{
          display: 'grid',
          gap: 'var(--nc-space-4)',
          justifyItems: 'center',
          maxWidth: 440,
          textAlign: 'center',
        }}
      >
        <LogoMark size={48} />
        <h1 style={{ fontSize: 'var(--nc-fs-section)', color: 'var(--nc-ink)' }}>
          We can&apos;t reach NUSTConnect right now
        </h1>
        <ErrorState message={message || 'The server did not answer. Your session is safe.'} onRetry={onRetry} />
      </div>
    </main>
  );
}
