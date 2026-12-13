import { useId, useMemo, useRef, useState } from 'react';
import type { InputHTMLAttributes } from 'react';
import { Input } from '@/components/ui/input';
import { getProductSuggestions, type SearchProduct } from '@/lib/product-search';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  products: SearchProduct[];
  value: string;
  onValueChange: (value: string) => void;
  onSuggestionSelect?: (product: SearchProduct) => void;
  suggestionLabel?: string;
};

export default function ProductSearchInput({ products, value, onValueChange, onSuggestionSelect, suggestionLabel = 'Product suggestions', ...props }: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const suggestions = useMemo(() => getProductSuggestions(products, value), [products, value]);
  const visible = open && suggestions.length > 0;
  const select = (product: SearchProduct) => {
    onValueChange((product.name || '').trim());
    onSuggestionSelect?.(product);
    setOpen(false);
    setActive(-1);
  };

  return (
    <>
      <Input {...props} ref={inputRef} value={value} autoComplete="off" role="combobox"
        aria-label={props['aria-label'] || props.placeholder || 'Search products'}
        aria-autocomplete="list" aria-expanded={visible} aria-controls={visible ? id : undefined}
        aria-activedescendant={visible && active >= 0 && active < suggestions.length ? `${id}-${active}` : undefined}
        onChange={event => { onValueChange(event.target.value); setOpen(true); setActive(-1); }}
        onFocus={event => { setOpen(true); props.onFocus?.(event); }}
        onBlur={event => { setOpen(false); props.onBlur?.(event); }}
        onKeyDown={event => {
          if (event.key === 'Escape') { setOpen(false); event.stopPropagation(); }
          else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && suggestions.length) {
            event.preventDefault(); setOpen(true);
            setActive(index => event.key === 'ArrowDown' ? (index + 1) % suggestions.length : (index <= 0 ? suggestions.length - 1 : index - 1));
          } else if (event.key === 'Enter' && visible && active >= 0 && active < suggestions.length) {
            event.preventDefault(); select(suggestions[active]);
          }
          props.onKeyDown?.(event);
        }}
      />
      {visible && (
        <div id={id} role="listbox" aria-label={suggestionLabel}
          className="absolute inset-x-0 top-full mt-1 z-[100] max-h-64 overflow-y-auto rounded-md border border-border bg-popover text-popover-foreground shadow-lg p-1">
          {suggestions.map((product, index) => (
            <div key={product.name} id={`${id}-${index}`} role="option" aria-selected={active === index}
              className={`cursor-pointer rounded px-3 py-2.5 text-start font-body text-sm break-words ${active === index ? 'bg-accent text-accent-foreground' : 'hover:bg-accent hover:text-accent-foreground'}`}
              onMouseDown={event => event.preventDefault()} onClick={() => select(product)}>
              {(product.name || '').trim()}
            </div>
          ))}
        </div>
      )}
    </>
  );
}