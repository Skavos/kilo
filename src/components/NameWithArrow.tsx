import { ChevronDown } from 'lucide-react';

/** A name that opens a list. The arrow never stands alone in a new line */
export function NameWithArrow({ name }: { name: string }) {
  const words = name.split(' ');
  return (
    <>
      {words.slice(0, -1).join(' ')}{' '}
      <span className="whitespace-nowrap">
        {words.at(-1)}
        <ChevronDown aria-hidden="true" className="inline-block w-[0.72em] h-[0.72em] ml-[0.28em] align-[0em] text-steel" strokeWidth={3} />
      </span>
    </>
  );
}
