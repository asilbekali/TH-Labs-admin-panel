import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CountryPicker } from './CountryPicker'

describe('CountryPicker', () => {
  afterEach(cleanup)

  it('shows the current country with its flag', () => {
    render(<CountryPicker value="UZ" onChange={() => {}} />)
    expect(screen.getByRole('button').textContent).toContain('🇺🇿')
    expect(screen.getByRole('button').textContent).toContain('Uzbekistan')
  })

  it('opens a searchable list and picks with Enter', () => {
    const onChange = vi.fn()
    render(<CountryPicker value="UZ" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button'))
    expect(screen.getAllByRole('option').length).toBeGreaterThan(200)
    const input = screen.getByPlaceholderText('Search country…')
    fireEvent.change(input, { target: { value: 'germ' } })
    expect(screen.getAllByRole('option')).toHaveLength(1)
    expect(screen.getByRole('option').textContent).toContain('🇩🇪')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith('DE')
  })
})
