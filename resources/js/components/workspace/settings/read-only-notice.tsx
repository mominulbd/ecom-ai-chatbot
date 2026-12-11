import { Alert } from '@/components/ui/alert';
import { useT } from '@/i18n';

/** Shown to agents on workspace settings pages (Figma 36:42968 "Permission denied" — view only). */
export function ReadOnlyNotice() {
    const t = useT();

    return (
        <Alert type="warning" description={t('workspace.settings.read_only')} />
    );
}
