import { useEffect, useMemo, useState } from 'react'
import {
  getClassAttendance,
  getClassDashboard,
  getClassRoster,
  getMyLearning,
  getStudentClassDetails,
  listClassAchievements,
  listClassAssessments,
  listAssignedClasses,
  listInstitutionLearningClasses,
  listOrganizationClasses,
  createClassAssessment,
  createStudentAchievement,
  saveAssessmentResults,
  saveClassAttendance,
} from '../services/learningService'

const attendanceStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']
const visualizationModes = ['stat', 'graph', 'gauge']
const currentDate = new Date().toISOString().slice(0, 10)

function MetricWidget({ label, value, mode, onModeChange, maximum = 100, suffix = '' }) {
  const numericValue = Number(value)
  const available = value !== null && value !== undefined && Number.isFinite(numericValue)
  const ratio = available && maximum > 0 ? Math.min(100, Math.max(0, numericValue / maximum * 100)) : 0

  return (
    <article className="learning-metric">
      <div className="learning-metric-header">
        <h3>{label}</h3>
        <label>
          <span className="sr-only">{label} visualization</span>
          <select aria-label={`${label} visualization`} onChange={(event) => onModeChange(event.target.value)} value={mode}>
            {visualizationModes.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      </div>
      {mode === 'gauge' ? (
        <div className="learning-gauge" style={{ '--gauge-value': `${ratio * 3.6}deg` }}>
          <span>{available ? `${numericValue.toFixed(label === 'Average performance' ? 1 : 0)}${suffix}` : '—'}</span>
        </div>
      ) : mode === 'graph' ? (
        <div className="learning-metric-graph" aria-label={`${label}: ${available ? numericValue : 'not available'}`}>
          <div style={{ width: `${ratio}%` }} />
          <strong>{available ? `${numericValue.toFixed(label === 'Average performance' ? 1 : 0)}${suffix}` : '—'}</strong>
        </div>
      ) : (
        <strong className="learning-metric-value">
          {available ? `${numericValue.toFixed(label === 'Average performance' ? 1 : 0)}${suffix}` : '—'}
        </strong>
      )}
    </article>
  )
}

function StudentLearning({ username }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getMyLearning().then((result) => {
      if (active) {
        setData(result)
        setError('')
      }
    }).catch((loadError) => {
      if (active) setError(loadError.message)
    })
    return () => { active = false }
  }, [username])

  return (
    <section className="learning-workspace" aria-labelledby="learning-heading">
      <header className="learning-heading">
        <div>
          <p className="eyebrow">YOUR LEARNING JOURNEY</p>
          <h1 id="learning-heading">My learning</h1>
          <p>Your attendance, assessment results, and achievements in one place.</p>
        </div>
      </header>
      {error && <p className="learning-error" role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading your learning records…</p>}
      {data && (
        <div className="learning-student-records">
          {data.institutions?.length > 0 && (
            <section className="learning-record-section" aria-labelledby="student-institutions-heading">
              <h2 id="student-institutions-heading">My organizations &amp; institutions</h2>
              <div className="learning-record-list">
                {data.institutions.map((institution) => (
                  <article
                    className="learning-record"
                    key={institution.institutionId}
                  >
                    <div>
                      <strong>{institution.institutionName}</strong>
                      <small>{institution.institutionType?.replaceAll('_', ' ')}</small>
                    </div>
                    <span>{institution.organizationName}</span>
                  </article>
                ))}
              </div>
            </section>
          )}
          <section className="learning-record-section">
            <h2>Attendance</h2>
            {data.attendance.length ? (
              <div className="learning-record-list">
                {data.attendance.map((entry) => (
                  <article className="learning-record" key={`${entry.classId}-${entry.date}`}>
                    <div>
                      <strong>{entry.className}</strong>
                      <small>{entry.date} · {entry.sectionName || 'Class'}</small>
                      <small>{entry.organizationName} · {entry.institutionName}</small>
                    </div>
                    <span className={`learning-status status-${(entry.status || 'unknown').toLowerCase()}`}>
                      {entry.status || 'Not recorded'}
                    </span>
                  </article>
                ))}
              </div>
            ) : <p className="learning-empty">No attendance records are available yet.</p>}
          </section>
          <section className="learning-record-section">
            <h2>Performance &amp; results</h2>
            {data.results.length ? (
              <div className="learning-record-list">
                {data.results.map((result) => (
                  <article className="learning-record" key={result.resultId}>
                    <div>
                      <strong>{result.assessmentTitle}</strong>
                      <small>{result.className} · {result.assessmentDate}</small>
                      <small>{result.organizationName} · {result.institutionName}</small>
                    </div>
                    <span className="learning-result-score">{result.score} / {result.maximumScore}<small>{result.percentage}%</small></span>
                  </article>
                ))}
              </div>
            ) : <p className="learning-empty">Your assessment results will appear here.</p>}
          </section>
          <section className="learning-record-section">
            <h2>Achievements</h2>
            {data.achievements.length ? (
              <div className="learning-record-list">
                {data.achievements.map((achievement) => (
                  <article className="learning-record" key={achievement.achievementId}>
                    <div>
                      <strong>{achievement.title}</strong>
                      <small>{achievement.className} · {achievement.date}</small>
                      <small>{achievement.organizationName} · {achievement.institutionName}</small>
                    </div>
                    <span className="learning-status status-present">{achievement.category}</span>
                  </article>
                ))}
              </div>
            ) : <p className="learning-empty">Your achievements will appear here.</p>}
          </section>
        </div>
      )}
    </section>
  )
}

export default function LearningWorkspace({ authContext }) {
  const roles = authContext.roles || []
  const isStudent = roles.includes('ROLE_STUDENT')
  const isTeacher = roles.includes('ROLE_TEACHER')
  const isPlatformAdmin = roles.includes('ROLE_SUPER_ADMIN')
  const isOrganizationAdmin = isPlatformAdmin || roles.includes('ROLE_ADMIN')
  const isInstitutionAdmin = roles.includes('ROLE_INSTITUTION_ADMIN')
  const organizations = authContext.organizations || []
  const institutionOptions = organizations.flatMap((organization) => (
    (organization.institutions || [])
      .filter((institution) => institution.roles?.includes('ROLE_INSTITUTION_ADMIN'))
      .map((institution) => ({
        ...institution,
        organizationId: organization.organizationId,
        organizationName: organization.name,
      }))
  )).filter((institution) => (
    !authContext.activeOrganizationId
    || institution.organizationId === authContext.activeOrganizationId
  ))
  const [selectedOrganizationId, setSelectedOrganizationId] = useState(
    authContext.activeOrganizationId || organizations[0]?.organizationId || '',
  )
  const [selectedInstitutionId, setSelectedInstitutionId] = useState(
    institutionOptions[0]?.institutionId || '',
  )
  const organizationId = isPlatformAdmin
    ? selectedOrganizationId
    : authContext.activeOrganizationId
  const [classes, setClasses] = useState([])
  const [classId, setClassId] = useState('')
  const [dashboard, setDashboard] = useState(null)
  const [roster, setRoster] = useState([])
  const [assessments, setAssessments] = useState([])
  const [achievements, setAchievements] = useState([])
  const [attendance, setAttendance] = useState([])
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [attendanceDate, setAttendanceDate] = useState(currentDate)
  const [classesLoading, setClassesLoading] = useState(true)
  const [loadedDataKey, setLoadedDataKey] = useState('')
  const [failedDataKey, setFailedDataKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const preferencesKey = `classpilot.learning.widgets.${authContext.username || 'user'}`
  const [widgetModes, setWidgetModes] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(preferencesKey) || '{}')
      return Object.fromEntries(['Students', 'Attendance rate', 'Average performance']
        .map((name) => [name, visualizationModes.includes(saved[name]) ? saved[name] : 'stat']))
    } catch (preferenceError) {
      console.error('Unable to read saved dashboard widget preferences.', preferenceError)
      return { Students: 'stat', 'Attendance rate': 'stat', 'Average performance': 'stat' }
    }
  })

  useEffect(() => {
    if (isStudent) return undefined
    if (!isTeacher && !isOrganizationAdmin && !isInstitutionAdmin) return undefined
    let active = true
    const request = isOrganizationAdmin
      ? organizationId
        ? listOrganizationClasses(organizationId)
        : Promise.resolve([])
      : isInstitutionAdmin
        ? selectedInstitutionId
          ? listInstitutionLearningClasses(selectedInstitutionId)
          : Promise.resolve([])
        : listAssignedClasses()
    request.then((items) => {
      if (!active) return
      setClasses(items)
      setClassId((current) => items.some((item) => item.classId === current)
        ? current
        : items[0]?.classId || '')
      setError('')
    }).catch((loadError) => {
      if (active) setError(loadError.message)
    }).finally(() => {
      if (active) setClassesLoading(false)
    })
    return () => { active = false }
  }, [isStudent, isTeacher, isOrganizationAdmin, isInstitutionAdmin, organizationId, selectedInstitutionId])

  useEffect(() => {
    if (!classId) return undefined
    let active = true
    const dataKey = `${classId}:${attendanceDate}`
    Promise.all([
      getClassDashboard(classId),
      getClassRoster(classId),
      getClassAttendance(classId, attendanceDate),
      listClassAssessments(classId),
      listClassAchievements(classId),
    ]).then(([classDashboard, classRoster, classAttendance, classAssessments, classAchievements]) => {
      if (!active) return
      setDashboard(classDashboard)
      setRoster(classRoster)
      setAssessments(classAssessments)
      setAchievements(classAchievements)
      setAttendance(classAttendance.map((entry) => ({
        ...entry,
        status: entry.status || '',
      })))
      setSelectedStudent(null)
      setLoadedDataKey(dataKey)
      setFailedDataKey('')
      setError('')
    }).catch((loadError) => {
      if (active) {
        setFailedDataKey(dataKey)
        setError(loadError.message)
      }
    })
    return () => { active = false }
  }, [classId, attendanceDate])

  const attendanceByStudent = useMemo(
    () => new Map(attendance.map((entry) => [entry.studentId, entry])),
    [attendance],
  )
  const markedCount = attendance.filter((entry) => entry.status).length
  const presentCount = attendance.filter((entry) => ['PRESENT', 'LATE'].includes(entry.status)).length
  const attendancePercentage = markedCount ? presentCount / markedCount * 100 : null
  const dataKey = `${classId}:${attendanceDate}`
  const loading = classesLoading
    || Boolean(classId && loadedDataKey !== dataKey && failedDataKey !== dataKey)
  const metrics = [
    { label: 'Students', value: dashboard?.totalStudents, maximum: 50 },
    { label: 'Attendance rate', value: attendancePercentage, maximum: 100, suffix: '%' },
    { label: 'Average performance', value: dashboard?.averagePercentage, maximum: 100, suffix: '%' },
  ]

  function changeWidgetMode(label, mode) {
    const nextModes = { ...widgetModes, [label]: mode }
    setWidgetModes(nextModes)
    try {
      window.localStorage.setItem(preferencesKey, JSON.stringify(nextModes))
    } catch (preferenceError) {
      setNotice(`Dashboard preferences could not be saved: ${preferenceError.message}`)
    }
  }

  async function openStudent(studentId) {
    setSelectedStudent(null)
    setError('')
    try {
      setSelectedStudent(await getStudentClassDetails(classId, studentId))
    } catch (loadError) {
      setError(loadError.message)
    }
  }

  async function saveAttendance() {
    const entries = attendance
      .filter((entry) => attendanceByStudent.get(entry.studentId)?.status)
      .map((entry) => ({
        studentId: entry.studentId,
        status: attendanceByStudent.get(entry.studentId).status,
      }))
    if (!entries.length) {
      setError('Mark attendance for at least one student before saving.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const saved = await saveClassAttendance(classId, attendanceDate, entries)
      setAttendance(saved.map((entry) => ({ ...entry, status: entry.status || '' })))
      setDashboard(await getClassDashboard(classId))
      setNotice('Attendance saved.')
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  async function createAssessment(event) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    setError('')
    try {
      await createClassAssessment(classId, {
        title: formData.get('title'),
        description: formData.get('description') || null,
        date: formData.get('date'),
        maximumScore: Number(formData.get('maximumScore')),
      })
      setAssessments(await listClassAssessments(classId))
      form.reset()
      setNotice('Assessment created.')
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  async function saveResult(event, assessmentId) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    setError('')
    try {
      await saveAssessmentResults(classId, assessmentId, [{
        studentId: formData.get('studentId'),
        score: Number(formData.get('score')),
        feedback: formData.get('feedback') || null,
      }])
      setDashboard(await getClassDashboard(classId))
      if (selectedStudent) {
        setSelectedStudent(await getStudentClassDetails(classId, selectedStudent.student.studentId))
      }
      form.reset()
      setNotice('Assessment result saved.')
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  async function recordAchievement(event) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    setError('')
    try {
      await createStudentAchievement(classId, {
        studentId: formData.get('studentId'),
        title: formData.get('title'),
        category: formData.get('category'),
        description: formData.get('description') || null,
        date: formData.get('date'),
      })
      setAchievements(await listClassAchievements(classId))
      if (selectedStudent) {
        setSelectedStudent(await getStudentClassDetails(classId, selectedStudent.student.studentId))
      }
      form.reset()
      setNotice('Achievement recorded.')
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  if (isStudent) return <StudentLearning username={authContext.username} />

  return (
    <section className="learning-workspace" aria-labelledby="learning-heading">
      <header className="learning-heading">
        <div>
          <p className="eyebrow">{isTeacher && !isInstitutionAdmin ? 'YOUR ASSIGNED CLASSROOMS' : isInstitutionAdmin && !isOrganizationAdmin ? 'INSTITUTION LEARNING' : 'ORGANIZATION LEARNING'}</p>
          <h1 id="learning-heading">{isTeacher && !isInstitutionAdmin ? 'My classes' : 'Class learning'}</h1>
          <p>{isTeacher && !isInstitutionAdmin
            ? 'Attendance, student progress, and learning records for your assigned classes.'
            : isInstitutionAdmin && !isOrganizationAdmin
              ? 'Learning records for classes in your institution.'
              : 'Learning records across the active organization.'}</p>
        </div>
        {isPlatformAdmin && organizations.length > 0 && (
          <label className="learning-picker">
            Organization
            <select
              aria-label="Learning organization"
              onChange={(event) => {
                setClassesLoading(true)
                setClasses([])
                setClassId('')
                setSelectedStudent(null)
                setSelectedOrganizationId(event.target.value)
              }}
              value={organizationId || ''}
            >
              {organizations.map((organization) => (
                <option key={organization.organizationId} value={organization.organizationId}>{organization.name}</option>
              ))}
            </select>
          </label>
        )}
        {isInstitutionAdmin && !isOrganizationAdmin && institutionOptions.length > 1 && (
          <label className="learning-picker">
            Institution
            <select
              aria-label="Learning institution"
              onChange={(event) => {
                setClassesLoading(true)
                setClasses([])
                setClassId('')
                setSelectedStudent(null)
                setSelectedInstitutionId(event.target.value)
              }}
              value={selectedInstitutionId}
            >
              {institutionOptions.map((institution) => (
                <option key={institution.institutionId} value={institution.institutionId}>
                  {institution.name} · {institution.organizationName}
                </option>
              ))}
            </select>
          </label>
        )}
        {classes.length > 0 && (
          <label className="learning-picker">
            Class
            <select
              aria-label="Learning class"
              onChange={(event) => {
                setSelectedStudent(null)
                setClassId(event.target.value)
              }}
              value={classId}
            >
              {classes.map((schoolClass) => (
                <option key={schoolClass.classId} value={schoolClass.classId}>
                  {schoolClass.className} · {schoolClass.institutionName}
                  {schoolClass.classTeacher
                    ? ` · Class teacher: ${schoolClass.divisionName} · ${schoolClass.teachingSubject}`
                    : ''}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>
      {error && <p className="learning-error" role="alert">{error}</p>}
      {notice && <p className="learning-notice" role="status">{notice}</p>}
      {loading && <p role="status">Loading class learning data…</p>}
      {!loading && !classes.length && !error && (
        <p className="learning-empty">{isTeacher && !isInstitutionAdmin
          ? 'No active class assignments are available.'
          : isInstitutionAdmin && !isOrganizationAdmin
            ? 'No active classes are available in your institution.'
            : 'Choose an active organization to view its classes.'}</p>
      )}
      {loadedDataKey === dataKey && dashboard && (
        <>
          <div className="learning-metrics">
            {metrics.map((metric) => (
              <MetricWidget
                key={metric.label}
                {...metric}
                mode={widgetModes[metric.label]}
                onModeChange={(mode) => changeWidgetMode(metric.label, mode)}
              />
            ))}
            <article className="learning-metric learning-attendance-summary">
              <h3>Today's attendance</h3>
              <p>{dashboard.present} present · {dashboard.absent} absent · {dashboard.late} late</p>
              <small>{dashboard.notRecorded} not recorded</small>
            </article>
          </div>
          <section className="learning-panel" aria-labelledby="top-performers-heading">
            <div className="learning-panel-heading">
              <div><h2 id="top-performers-heading">Top performers</h2><p>Highest average assessment percentages in this class.</p></div>
            </div>
            {dashboard.topPerformers?.length ? (
              <div className="learning-performers">
                {dashboard.topPerformers.map((performer, index) => (
                  <div className="learning-performer" key={performer.studentId}>
                    <span className="learning-performer-rank">{index + 1}</span>
                    <button onClick={() => openStudent(performer.studentId)} type="button">{performer.name}</button>
                    <strong>{performer.averagePercentage}%</strong>
                  </div>
                ))}
              </div>
            ) : <p className="learning-empty">Performance rankings will appear after results are recorded.</p>}
          </section>
          <section className="learning-panel" aria-labelledby="roster-heading">
            <div className="learning-panel-heading">
              <div><h2 id="roster-heading">Students</h2><p>Select a student to view class details.</p></div>
            </div>
            {roster.length ? (
              <div className="learning-roster">
                {roster.map((student) => (
                  <button className="learning-roster-student" key={student.studentId} onClick={() => openStudent(student.studentId)} type="button">
                    <span><strong>{student.name}</strong><small>{student.sectionName || 'No division assigned'}</small></span>
                    <span aria-hidden="true">›</span>
                  </button>
                ))}
              </div>
            ) : <p className="learning-empty">No active students are enrolled in this class.</p>}
          </section>
          <section className="learning-panel" aria-labelledby="attendance-heading">
            <div className="learning-panel-heading">
              <div><h2 id="attendance-heading">Attendance management</h2><p>Mark and save attendance for the selected date.</p></div>
              <label className="learning-picker">Date<input
                aria-label="Attendance date"
                onChange={(event) => setAttendanceDate(event.target.value)}
                type="date"
                value={attendanceDate}
              /></label>
            </div>
            {attendance.length > 0 && (
              <>
                <div className="learning-attendance-list">
                  {attendance.map((entry) => (
                    <label className="learning-attendance-row" key={entry.studentId}>
                      <span>{entry.studentName}</span>
                      <select
                        aria-label={`Attendance for ${entry.studentName}`}
                        onChange={(event) => setAttendance((current) => current.map((record) => (
                          record.studentId === entry.studentId ? { ...record, status: event.target.value } : record
                        )))}
                        value={attendanceByStudent.get(entry.studentId)?.status || ''}
                      >
                        <option value="">Not recorded</option>
                        {attendanceStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
                <button className="button button-primary" disabled={saving} onClick={saveAttendance} type="button">
                  {saving ? 'Saving…' : 'Save attendance'}
                </button>
              </>
            )}
          </section>
          <section className="learning-panel" aria-labelledby="assessments-heading">
            <div className="learning-panel-heading">
              <div><h2 id="assessments-heading">Assessments &amp; results</h2><p>Create assessments and save individual student scores.</p></div>
            </div>
            <form className="learning-form" onSubmit={createAssessment}>
              <label>Assessment title<input maxLength="120" name="title" required /></label>
              <label>Date<input defaultValue={currentDate} name="date" required type="date" /></label>
              <label>Maximum score<input max="999999.99" min="0.01" name="maximumScore" required step="0.01" type="number" /></label>
              <label>Description<input maxLength="500" name="description" /></label>
              <button className="button button-primary" type="submit">Create assessment</button>
            </form>
            {assessments.length ? (
              <div className="learning-record-list">
                {assessments.map((assessment) => (
                  <article className="learning-assessment" key={assessment.assessmentId}>
                    <div><strong>{assessment.title}</strong><small>{assessment.date} · Maximum {assessment.maximumScore}</small></div>
                    <form className="learning-inline-form" onSubmit={(event) => saveResult(event, assessment.assessmentId)}>
                      <label>Student<select name="studentId" required defaultValue=""><option disabled value="">Choose student</option>{roster.map((student) => <option key={student.studentId} value={student.studentId}>{student.name}</option>)}</select></label>
                      <label>Score<input max={assessment.maximumScore} min="0" name="score" required step="0.01" type="number" /></label>
                      <label>Feedback<input maxLength="500" name="feedback" /></label>
                      <button className="button button-primary" type="submit">Save result</button>
                    </form>
                  </article>
                ))}
              </div>
            ) : <p className="learning-empty">No assessments have been created for this class.</p>}
          </section>
          <section className="learning-panel" aria-labelledby="achievements-heading">
            <div className="learning-panel-heading">
              <div><h2 id="achievements-heading">Achievements</h2><p>Recognize student progress and accomplishments.</p></div>
            </div>
            <form className="learning-form" onSubmit={recordAchievement}>
              <label>Student<select name="studentId" required defaultValue=""><option disabled value="">Choose student</option>{roster.map((student) => <option key={student.studentId} value={student.studentId}>{student.name}</option>)}</select></label>
              <label>Title<input maxLength="120" name="title" required /></label>
              <label>Category<input maxLength="40" name="category" required /></label>
              <label>Date<input defaultValue={currentDate} name="date" required type="date" /></label>
              <label>Description<input maxLength="1000" name="description" /></label>
              <button className="button button-primary" type="submit">Record achievement</button>
            </form>
            {achievements.length ? (
              <div className="learning-record-list">
                {achievements.map((achievement) => (
                  <article className="learning-record" key={achievement.achievementId}>
                    <div><strong>{achievement.title}</strong><small>{achievement.className} · {achievement.date} · {achievement.category}</small></div>
                    <span>{achievement.studentName}</span>
                  </article>
                ))}
              </div>
            ) : <p className="learning-empty">No achievements have been recorded for this class.</p>}
          </section>
          {classId && selectedStudent && (
            <section className="learning-panel" aria-labelledby="student-details-heading">
              <div className="learning-panel-heading">
                <div><h2 id="student-details-heading">{selectedStudent.student.name}</h2><p>{selectedStudent.className} · {selectedStudent.student.sectionName || 'No division'}</p></div>
                <button className="overview-link-button" onClick={() => setSelectedStudent(null)} type="button">Close details</button>
              </div>
              <div className="learning-student-detail-grid">
                <div><h3>Attendance</h3>{selectedStudent.attendance.map((entry) => <p key={entry.date}>{entry.date}: {entry.status}</p>)}{!selectedStudent.attendance.length && <p>No records yet.</p>}</div>
                <div><h3>Results</h3>{selectedStudent.results.map((result) => <p key={result.resultId}>{result.assessmentTitle}: {result.score}/{result.maximumScore} ({result.percentage}%)</p>)}{!selectedStudent.results.length && <p>No results yet.</p>}</div>
                <div><h3>Achievements</h3>{selectedStudent.achievements.map((item) => <p key={item.achievementId}>{item.title} · {item.category}</p>)}{!selectedStudent.achievements.length && <p>No achievements yet.</p>}</div>
              </div>
            </section>
          )}
        </>
      )}
    </section>
  )
}
