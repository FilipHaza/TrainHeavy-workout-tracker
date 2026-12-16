import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LegalAboutCard } from '../LegalAboutCard';

describe('LegalAboutCard', () => {
  it('renders privacy and fitness disclaimers and opens open-source licenses sheet', () => {
    render(<LegalAboutCard />);

    expect(screen.getByText('About, Privacy & Legal')).toBeInTheDocument();
    expect(screen.getByText(/browser IndexedDB/i)).toBeInTheDocument();
    expect(screen.getByText(/provided “as is” under the MIT License/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /View Open-Source Licenses & Notices/i }));

    const dialog = screen.getByRole('dialog', { name: 'Open-Source Licenses' });
    expect(dialog).toBeInTheDocument();
    expect(
      within(dialog).getByText(/This product includes software developed by Ivan Vulović/i),
    ).toBeInTheDocument();
    expect(within(dialog).getAllByText(/Copyright 2024 Ivan Vulović/i).length).toBeGreaterThanOrEqual(
      1,
    );
    expect(within(dialog).getByText(/Apache-2\.0 NOTICE \(body-muscles\)/i)).toBeInTheDocument();

    const fullLicensesLink = within(dialog).getByRole('link', { name: /Open Full License Texts/i });
    expect(fullLicensesLink).toHaveAttribute('href', expect.stringContaining('THIRD_PARTY_LICENSES.txt'));
    expect(fullLicensesLink).toHaveAttribute('target', '_blank');
  });
});
