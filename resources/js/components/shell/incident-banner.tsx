import { usePage } from '@inertiajs/react';
import { Alert } from '@/components/ui/alert';
import { useT } from '@/i18n';

/**
 * Platform incident banner — full-width alert on top of the tenant app while a platform admin has an
 * incident open with "Show incident banner to tenants" on (Admin → System health). Minor = warning,
 * major/critical = error. Not dismissable while the incident is active. Driven by `platform_incident`.
 */
export function IncidentBanner() {
    const t = useT();
    const { platform_incident: incident, locale } = usePage().props;

    if (!incident) {
        return null;
    }

    const since = new Date(incident.started_at).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Dhaka',
    });

    return (
        <div className="shrink-0 px-4 pt-3 md:px-8" role="alert">
            <Alert
                type={incident.severity === 'minor' ? 'warning' : 'error'}
                title={
                    <span>
                        {t('core.shell.incident_label')} · {incident.title}{' '}
                        <span className="font-normal text-secondary">
                            ({t('core.shell.incident_since', { time: since })})
                        </span>
                    </span>
                }
                description={
                    incident.message ? (
                        <span lang={locale === 'bn' ? 'bn' : 'en'}>
                            {incident.message}
                        </span>
                    ) : undefined
                }
            />
        </div>
    );
}
