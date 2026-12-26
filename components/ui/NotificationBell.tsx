"use client";

import { useEffect } from "react";
import useNotifications from "../../hooks/useNotifications";

/** The tray owns the bell trigger so compact and desktop views share one feed. */
export default function NotificationBell() {
  const {
    notifications, unreadCount, markAllRead, clearNotifications, dismissNotification,
    dndEnabled, setDndEnabled,
  } = useNotifications();

  useEffect(() => {
    if (unreadCount) markAllRead();
  }, [unreadCount, markAllRead]);

  return (
    <>
      <label>
        <input type="checkbox" aria-label="Do not disturb" checked={dndEnabled} onChange={event => setDndEnabled(event.target.checked)} />
        Do not disturb
      </label>
      <p>Hide unread badges while keeping events here.</p>
      {notifications.length === 0 ? (
        <p role="status">No notifications</p>
      ) : (
        <>
          {notifications.map(({ id, title, body, timestamp, appId, priority }) => (
            <article key={id}>
              <button type="button" aria-label={`Dismiss ${title}`} onClick={() => dismissNotification(appId, id)}>×</button>
              <h3>{title}</h3>
              {body && <p>{body}</p>}
              <time dateTime={new Date(timestamp).toISOString()}>
                {new Date(timestamp).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}
                {priority === "critical" || priority === "high" ? ` · ${priority} priority` : ""}
              </time>
            </article>
          ))}
          <button type="button" onClick={() => clearNotifications()}>Dismiss all</button>
        </>
      )}
    </>
  );
}
