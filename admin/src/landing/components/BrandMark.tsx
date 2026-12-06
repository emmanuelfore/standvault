const logoUrl = import.meta.env.BASE_URL + 'standvault.svg';

export function BrandMark({ className = 'h-6 w-6' }: { className?: string }) {
  return <img src={logoUrl} alt="" className={className + ' shrink-0 rounded-md object-cover'} />;
}
