import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ProductSearchInput from './ProductSearchInput';

afterEach(cleanup);
const products = [{ id: 'nike', name: 'Nike Air Force 1' }, { id: 'adidas', name: 'Adidas Berry' }];
function Search({ onSelect = () => {} }: { onSelect?: (product: { id?: string }) => void }) {
  const [value, setValue] = useState('');
  return <div className="relative"><ProductSearchInput products={products} value={value} onValueChange={setValue} onSuggestionSelect={onSelect} aria-label="Search products" /></div>;
}
describe('product autocomplete selection', () => {
  it('selects a typed product name using arrow keys and Enter, then closes suggestions', () => {
    render(<Search />);
    const input = screen.getByRole('combobox', { name: 'Search products' });
    fireEvent.change(input, { target: { value: 'nik' } });
    expect(screen.getByRole('option', { name: 'Nike Air Force 1' })).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveValue('Nike Air Force 1');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
  it('selects the actual product on click for an order picker', () => {
    const onSelect = vi.fn();
    render(<Search onSelect={onSelect} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'adi' } });
    fireEvent.click(screen.getByRole('option', { name: 'Adidas Berry' }));
    expect(onSelect).toHaveBeenCalledWith(products[1]);
    expect(screen.getByRole('combobox')).toHaveValue('Adidas Berry');
  });
  it('dismisses with Escape and leaves unmatched typed searches unchanged', () => {
    render(<Search />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'nik' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'not a product' } });
    expect(input).toHaveValue('not a product');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});