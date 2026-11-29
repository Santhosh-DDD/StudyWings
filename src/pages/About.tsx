import { BadgeCheck, GraduationCap, ShieldCheck, Upload, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PublicPage } from '../components/PublicPage'
import { buttonClasses, Card } from '../components/ui'

export default function About() {
  return (
    <PublicPage
      title="About"
      heading="About StudyWings"
      description="A focused place for engineering students to find trustworthy study material."
    >
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card padding="lg" className="space-y-4 text-fg-muted">
          <h2 className="text-xl font-semibold text-fg">Why we built it</h2>
          <p>
            Study material is usually scattered across group chats, drives and old folders, and it is hard to tell what is
            current or accurate. StudyWings organises notes, previous-year question papers and syllabus documents by
            department, regulation, semester, subject and unit, so you can find what matches your course in a few clicks.
          </p>
          <p>
            Every upload is reviewed by an administrator before students can see it. Resources are shown in the browser,
            and downloads are offered only where the uploader and reviewers allow it.
          </p>
        </Card>
        <Card padding="lg">
          <h2 className="text-xl font-semibold text-fg">How it works</h2>
          <ol className="mt-4 space-y-4">
            <Step icon={<GraduationCap />} title="Students" body="Browse by semester and subject, read PDFs online and keep track of what you opened." />
            <Step icon={<Upload />} title="Contributors" body="Approved contributors upload notes, PYQs and syllabus documents for review." />
            <Step icon={<BadgeCheck />} title="Reviewers" body="Administrators check each upload, then publish it or explain what to fix." />
          </ol>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <ShieldCheck className="size-6 text-primary-600" aria-hidden="true" />
          <h2 className="mt-2 font-semibold text-fg">Privacy and safety</h2>
          <p className="mt-1 text-sm text-fg-muted">
            Files are stored privately and opened through short-lived links. Your bookmarks and reading history are visible
            only to you.
          </p>
        </Card>
        <Card>
          <Users className="size-6 text-primary-600" aria-hidden="true" />
          <h2 className="mt-2 font-semibold text-fg">Want to contribute?</h2>
          <p className="mt-1 text-sm text-fg-muted">
            Create an account and choose “Study and contribute”. An administrator will review your request.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Link to="/register" className={buttonClasses('primary')}>
              Create an account
            </Link>
            <Link to="/contact" className={buttonClasses('secondary')}>
              Contact us
            </Link>
          </div>
        </Card>
      </div>
    </PublicPage>
  )
}

function Step({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-600 [&>svg]:size-5" aria-hidden="true">
        {icon}
      </span>
      <div>
        <p className="font-medium text-fg">{title}</p>
        <p className="text-sm text-fg-muted">{body}</p>
      </div>
    </li>
  )
}
