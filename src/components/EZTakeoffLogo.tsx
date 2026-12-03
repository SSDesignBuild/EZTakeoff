import './EZTakeoffLogo.css';

export function EZTakeoffLogo({ decorative = false, wordmark = false }: { decorative?: boolean; wordmark?: boolean }) {
  return <img className={'ez-brand-logo' + (wordmark ? ' ez-brand-wordmark' : '')}
    src={wordmark ? '/brand/wordmark-gold.png' : '/brand/logo-gold.png'}
    alt={decorative ? '' : 'EZTakeoff'} width={wordmark ? 720 : 600} height={wordmark ? 87 : 400} />;
}
