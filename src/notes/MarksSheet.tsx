import { Plus, Trash2, X } from 'lucide-react'
import { usePref } from '../lib/prefs'
import { shareOf, sumUp, type Course, type Mark } from '../lib/marks'
import { useState } from 'react'
import { ToolSheet } from './ToolSheet'

const newMark = (id: number): Mark => ({ id, name: '', got: '', counts: '' })
const newCourse = (id: number): Course => ({ id, name: '', aim: '', marks: [newMark(1), newMark(2), newMark(3)] })
const percent = (share: number) => `${(share * 100).toFixed(1).replace(/\.0$/, '')}%`

// The marks of each course, what they come to, and what the rest must be (lib/marks.ts).
export default function MarksSheet({ onClose }: { onClose(): void }) {
  const [courses, setCourses] = usePref<Course[]>('marks', [newCourse(1)])
  const [open, setOpen] = useState(courses[0]?.id ?? 1)
  const course = courses.find(c => c.id === open) ?? courses[0]
  const put = (change: Partial<Course>) => setCourses(courses.map(c => c.id === course.id ? { ...c, ...change } : c))
  const mark = (id: number, change: Partial<Mark>) => put({ marks: course.marks.map(m => m.id === id ? { ...m, ...change } : m) })
  const next = (list: { id: number }[]) => Math.max(0, ...list.map(one => one.id)) + 1
  const add = () => { const made = newCourse(next(courses)); setCourses([...courses, made]); setOpen(made.id) }
  const drop = () => { const rest = courses.filter(c => c.id !== course.id); const kept = rest.length ? rest : [newCourse(1)]; setCourses(kept); setOpen(kept[0].id) }
  const { sofar, needed, left, bad } = sumUp(course), aim = shareOf(course.aim)
  return (
    <ToolSheet name="My marks" note="What each course comes to, and what you need in the rest. A mark can be 17/20 or 85." onClose={onClose}>
      <div className="tool-tabs">
        {courses.map((c, i) => <button key={c.id} className={c.id === course.id ? 'primary' : 'soft'} onClick={() => setOpen(c.id)}>{c.name ? <span translate="no">{c.name}</span> : `Course ${i + 1}`}</button>)}
        <button className="soft" aria-label="Another course" title="Another course" onClick={add}><Plus size={15} aria-hidden /></button>
      </div>
      <div className="tool-row"><label>Course<input value={course.name} onChange={e => put({ name: e.target.value })} /></label><label>I want to end with<input value={course.aim} placeholder="70" inputMode="decimal" onChange={e => put({ aim: e.target.value })} /></label></div>
      <table className="marks">
        <thead><tr><th>Test or work</th><th>Mark</th><th>Counts for</th><th /></tr></thead>
        <tbody>{course.marks.map(m => <tr key={m.id} data-bad={bad.includes(m.id) || undefined}>
          <td><input aria-label="Test or work" value={m.name} onChange={e => mark(m.id, { name: e.target.value })} /></td>
          <td><input aria-label="Mark" inputMode="text" value={m.got} placeholder="–" onChange={e => mark(m.id, { got: e.target.value })} /></td>
          <td><input aria-label="Counts for" inputMode="decimal" value={m.counts} placeholder="1" onChange={e => mark(m.id, { counts: e.target.value })} /></td>
          <td><button aria-label="Take out" onClick={() => put({ marks: course.marks.filter(other => other.id !== m.id) })}><X size={14} aria-hidden /></button></td>
        </tr>)}</tbody>
      </table>
      <div className="copies-row"><button className="soft" onClick={() => put({ marks: [...course.marks, newMark(next(course.marks))] })}><Plus size={15} aria-hidden /> Another mark</button><button className="soft" onClick={drop}><Trash2 size={15} aria-hidden /> Remove this course</button></div>
      <div className="marks-sum" role="status">
        <p><span>So far</span><b>{sofar === null ? '–' : percent(sofar)}</b></p>
        {aim !== null && left > 0 && needed !== null && <p><span>{needed <= 0 ? 'You have it already, whatever comes' : needed > 1 ? 'Out of reach: it would take' : 'Needed in the rest'}</span>{needed > 0 && <b>{percent(needed)}</b>}</p>}
      </div>
      {bad.length > 0 && <p className="menu-note" role="alert">A mark is written 17/20 or 85, and what it counts for as a number.</p>}
    </ToolSheet>
  )
}
