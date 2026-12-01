import type { ComponentProps } from 'react';
import { Box } from '@petal/ui';

export function Section({
    title,
    ...props
}: Omit<ComponentProps<typeof Box>, 'title'> & { title: string }) {
    return <Box {...props} title={<span className="font-bold text-fg">{title}</span>} />;
}
