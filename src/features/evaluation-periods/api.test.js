import { describe, expect, it, beforeEach, vi } from 'vitest'

// Mock del cliente Supabase: solo soporta la cadena que usa
// getEvaluationPeriodsBySubject / createEvaluationPeriod.
const db = vi.hoisted(() => ({ periods: [], inserts: [] }))

vi.mock('../../lib/supabase.js', () => ({
  supabase: {
    from: (table) => {
      if (table !== 'evaluation_periods') {
        throw new Error(`Tabla inesperada en el mock: ${table}`)
      }
      return {
        select: () => ({
          eq: (col, val) => ({
            order: async () => ({
              data: db.periods.filter((p) => p[col] === val),
              error: null,
            }),
          }),
        }),
        insert: (row) => ({
          select: () => ({
            single: async () => {
              const created = {
                id: `period-${db.inserts.length + 1}`,
                subject_id: row.subject_id,
                nombre: row.nombre,
                fecha: row.fecha,
              }
              db.inserts.push(created)
              db.periods.push(created)
              return { data: created, error: null }
            },
          }),
        }),
      }
    },
  },
}))

import { ensureEvaluationPeriodForEvent } from './api.js'

describe('ensureEvaluationPeriodForEvent', () => {
  beforeEach(() => {
    db.periods = []
    db.inserts = []
  })

  it('crea el periodo cuando no existe ninguno con ese nombre', async () => {
    const result = await ensureEvaluationPeriodForEvent({
      subject_id: 'sub-1',
      nombre: 'Parcial 1',
      fecha: '2026-12-15',
    })

    expect(result.nombre).toBe('Parcial 1')
    expect(result.fecha).toBe('2026-12-15')
    expect(db.inserts).toHaveLength(1)
  })

  it('no duplica si ya existe con distinta capitalización', async () => {
    db.periods.push({ id: 'p-existente', subject_id: 'sub-1', nombre: 'parcial 1', fecha: '2026-12-10' })

    const result = await ensureEvaluationPeriodForEvent({
      subject_id: 'sub-1',
      nombre: '  PARCIAL 1  ',
      fecha: '2026-12-15',
    })

    expect(result.id).toBe('p-existente')
    expect(db.inserts).toHaveLength(0)
  })

  it('crea uno nuevo si el mismo nombre existe en OTRA materia', async () => {
    db.periods.push({ id: 'p-otra', subject_id: 'sub-2', nombre: 'Parcial 1', fecha: null })

    const result = await ensureEvaluationPeriodForEvent({
      subject_id: 'sub-1',
      nombre: 'Parcial 1',
      fecha: null,
    })

    expect(result.id).toBe('period-1')
    expect(db.inserts).toHaveLength(1)
  })

  it('devuelve null y no consulta nada si no hay materia', async () => {
    const result = await ensureEvaluationPeriodForEvent({
      subject_id: null,
      nombre: 'Parcial 1',
      fecha: '2026-12-15',
    })

    expect(result).toBeNull()
    expect(db.inserts).toHaveLength(0)
  })

  it('devuelve null y no consulta nada si el nombre está vacío', async () => {
    const result = await ensureEvaluationPeriodForEvent({
      subject_id: 'sub-1',
      nombre: '   ',
      fecha: '2026-12-15',
    })

    expect(result).toBeNull()
    expect(db.inserts).toHaveLength(0)
  })
})
