import { ArrowRightIcon, ArrowUpRightIcon } from '@heroicons/react/24/outline';

/**
 * An arrow that leaves as a copy arrives. Put it inside a link with the
 * "relay" class. Use "out" for links that leave the site.
 */
export default function ArrowRelay({ direction = 'right' }: { direction?: 'right' | 'out' }) {
  const Icon = direction === 'out' ? ArrowUpRightIcon : ArrowRightIcon;
  return (
    <span className="relay-arrow" data-direction={direction} aria-hidden="true">
      <Icon className="relay-leaving" strokeWidth={2} />
      <Icon className="relay-arriving" strokeWidth={2} />
    </span>
  );
}
