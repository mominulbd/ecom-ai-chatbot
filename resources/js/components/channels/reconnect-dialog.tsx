import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChannelLogo } from '@/components/ui/channel-icon';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useT } from '@/i18n';
import channelRoutes from '@/routes/channels';
import { channelKind, channelTitle } from './channel-meta';
import type { Channel } from './types';

/** Reconnect modal (Figma 41:65714). WhatsApp reconnects through Embedded Signup (`onWhatsapp`). */
export function ReconnectDialog({
    channel,
    onOpenChange,
    onWhatsapp,
}: {
    channel: Channel | null;
    onOpenChange: (open: boolean) => void;
    onWhatsapp: () => void;
}) {
    const t = useT();
    const provider =
        channel?.type === 'instagram'
            ? 'Instagram'
            : channel?.type === 'whatsapp'
              ? 'WhatsApp'
              : 'Facebook';
    const go = () => {
        if (!channel) return;
        if (channel.type === 'whatsapp') {
            onOpenChange(false);
            onWhatsapp();
            return;
        }
        window.location.href =
            channel.type === 'instagram'
                ? channelRoutes.instagram.connect().url
                : channelRoutes.facebook.connect().url;
    };

    return (
        <Dialog open={channel !== null} onOpenChange={onOpenChange}>
            <DialogContent size="sm" closeLabel={t('core.common.close')}>
                {channel ? (
                    <>
                        <DialogHeader>
                            <div className="mb-2">
                                <ChannelLogo
                                    channel={channelKind(channel)}
                                    size={40}
                                />
                            </div>
                            <DialogTitle>
                                {t('channels.reconnect.title')}
                            </DialogTitle>
                            <DialogDescription>
                                {t('channels.reconnect.body', {
                                    name: channelTitle(channel),
                                })}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogBody />
                        <DialogFooter>
                            <Button
                                variant="secondary"
                                onClick={() => onOpenChange(false)}
                            >
                                {t('core.common.cancel')}
                            </Button>
                            <Button onClick={go}>
                                <RefreshCw aria-hidden />
                                {t('channels.reconnect.cta', { provider })}
                            </Button>
                        </DialogFooter>
                    </>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}
