import { z } from 'zod'

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .transform((v) => (v === '' ? null : v))

const code = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'Enter a code.')
    .max(max, `Use at most ${max} characters.`)
    .regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/, 'Use letters, numbers, spaces, dots, dashes or slashes.')

export const departmentSchema = z.object({
  code: code(16).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, 'Enter a name (at least 2 characters).').max(120, 'Use at most 120 characters.'),
  description: optionalText(2000),
})

export const regulationSchema = z.object({
  department_id: z.uuid('Select a department.'),
  code: code(32).transform((v) => v.toUpperCase()),
  name: optionalText(120),
  effective_year: z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === '') return null
      const n = Number(v)
      if (!Number.isInteger(n) || n < 1990 || n > 2100) {
        ctx.addIssue({ code: 'custom', message: 'Enter a year between 1990 and 2100.' })
        return z.NEVER
      }
      return n
    }),
})

export const semesterSchema = z.object({
  regulation_id: z.uuid('Select a regulation.'),
  number: z.coerce.number().int('Select a semester number.').min(1, 'Select a semester number.').max(12),
})

export const subjectSchema = z.object({
  semester_id: z.uuid('Select a semester.'),
  code: code(32).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, 'Enter a name (at least 2 characters).').max(200, 'Use at most 200 characters.'),
  credits: z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === '') return null
      const n = Number(v)
      if (Number.isNaN(n) || n < 0 || n > 30 || Math.round(n * 10) !== n * 10) {
        ctx.addIssue({ code: 'custom', message: 'Enter credits between 0 and 30 (one decimal place).' })
        return z.NEVER
      }
      return n
    }),
  description: optionalText(4000),
})

export const unitSchema = z.object({
  subject_id: z.uuid('Select a subject.'),
  unit_number: z.coerce
    .number({ error: 'Enter a unit number.' })
    .int('Use a whole number.')
    .min(1, 'Use a number from 1 to 20.')
    .max(20, 'Use a number from 1 to 20.'),
  title: z.string().trim().min(2, 'Enter a title (at least 2 characters).').max(200, 'Use at most 200 characters.'),
})

export const topicTitleSchema = z
  .string()
  .trim()
  .min(2, 'Enter a topic (at least 2 characters).')
  .max(300, 'Use at most 300 characters.')

export type DepartmentInput = z.output<typeof departmentSchema>
export type RegulationInput = z.output<typeof regulationSchema>
export type SemesterInput = z.output<typeof semesterSchema>
export type SubjectInput = z.output<typeof subjectSchema>
export type UnitInput = z.output<typeof unitSchema>
