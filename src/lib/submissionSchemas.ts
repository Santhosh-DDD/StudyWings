import { z } from 'zod'

const uuid = (message: string) => z.uuid(message)

/** Metadata for a contributor submission (the file is validated separately). */
export const submissionSchema = z
  .object({
    title: z.string().trim().min(3, 'Enter a title (at least 3 characters).').max(200, 'Use at most 200 characters.'),
    description: z.string().trim().max(2000, 'Use at most 2000 characters.'),
    department: uuid('Select a department.'),
    regulation: uuid('Select a regulation.'),
    semester: uuid('Select a semester.'),
    subject: uuid('Select a subject.'),
    unit: z.string(),
    resource_type: z.enum(['notes', 'pyq', 'syllabus'], { error: 'Select a resource type.' }),
  })
  .superRefine((v, ctx) => {
    if (v.resource_type !== 'syllabus' && !z.uuid().safeParse(v.unit).success) {
      ctx.addIssue({ code: 'custom', path: ['unit'], message: 'Select a unit for notes and PYQs.' })
    }
  })

export type SubmissionFormValues = z.input<typeof submissionSchema>
