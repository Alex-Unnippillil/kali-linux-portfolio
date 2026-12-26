"use client";

import { useEffect } from 'react';
import { useNotifications, PushNotificationInput } from '../../hooks/useNotifications';

export const SystemNotifications = () => {
    const { pushNotification } = useNotifications();

    useEffect(() => {
        const handleSystemNotification = (event: Event) => {
            const customEvent = event as CustomEvent<PushNotificationInput>;
            if (customEvent.detail) {
                pushNotification(customEvent.detail);
            }
        };

        window.addEventListener('system-notification', handleSystemNotification);

        return () => {
            window.removeEventListener('system-notification', handleSystemNotification);
        };
    }, [pushNotification]);

    return null;
};

export default SystemNotifications;
