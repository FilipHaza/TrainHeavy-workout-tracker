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
    expect(within(dialog).queryByText(/body-muscles/i)).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/Ivan Vulović/i)).not.toBeInTheDocument();
    expect(within(dialog).getByText('@fontsource-variable/inter')).toBeInTheDocument();
    expect(within(dialog).getByText('dexie & dexie-react-hooks')).toBeInTheDocument();

    const fullLicensesLink = within(dialog).getByRole('link', { name: /Open Full License Texts/i });
    expect(fullLicensesLink).toHaveAttribute('href', expect.stringContaining('THIRD_PARTY_LICENSES.txt'));
    expect(fullLicensesLink).toHaveAttribute('target', '_blank');
  });
});
