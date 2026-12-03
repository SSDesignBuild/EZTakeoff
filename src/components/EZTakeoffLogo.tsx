import './EZTakeoffLogo.css';

export function EZTakeoffLogo({ decorative = false }: { decorative?: boolean }) {
  return <img className="ez-brand-logo" src="/brand/eztakeoff-logo.jpg"
    alt={decorative ? '' : 'EZTakeoff'} width={540} height={270} />;
}
