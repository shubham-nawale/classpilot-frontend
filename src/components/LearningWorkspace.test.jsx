import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LearningWorkspace from './LearningWorkspace'
import {
  createClassAssessment,
  createStudentAchievement,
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
  saveAssessmentResults,
  saveClassAttendance,
} from '../services/learningService'

vi.mock('../services/learningService', () => ({
  createClassAssessment: vi.fn(),
  createStudentAchievement: vi.fn(),
  getClassAttendance: vi.fn(),
  getClassDashboard: vi.fn(),
  getClassRoster: vi.fn(),
  getMyLearning: vi.fn(),
  getStudentClassDetails: vi.fn(),
  listClassAchievements: vi.fn(),
  listClassAssessments: vi.fn(),
  listAssignedClasses: vi.fn(),
  listInstitutionLearningClasses: vi.fn(),
  listOrganizationClasses: vi.fn(),
  saveAssessmentResults: vi.fn(),
  saveClassAttendance: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  listAssignedClasses.mockResolvedValue([{
    classId: 'class-1',
    className: 'Grade 8',
    institutionName: 'North Campus',
    classTeacher: true,
    divisionName: 'Division A',
    teachingSubject: 'Mathematics',
  }])
  getClassDashboard.mockResolvedValue({
    totalStudents: 1,
    present: 0,
    absent: 0,
    late: 0,
    notRecorded: 1,
    averagePercentage: 84,
    topPerformers: [{ studentId: 'student-1', name: 'Student One', averagePercentage: 92 }],
  })
  getClassRoster.mockResolvedValue([{
    studentId: 'student-1',
    name: 'Student One',
    sectionName: 'Division A',
  }])
  getClassAttendance.mockResolvedValue([{
    studentId: 'student-1',
    studentName: 'Student One',
    status: null,
  }])
  listClassAssessments.mockResolvedValue([])
  listClassAchievements.mockResolvedValue([])
  listInstitutionLearningClasses.mockResolvedValue([{
    classId: 'class-1',
    className: 'Grade 8',
    institutionName: 'North Campus',
  }])
  saveClassAttendance.mockResolvedValue([{
    studentId: 'student-1',
    studentName: 'Student One',
    status: 'PRESENT',
  }])
  getStudentClassDetails.mockResolvedValue({
    className: 'Grade 8',
    student: { name: 'Student One', sectionName: 'Division A' },
    attendance: [{ date: '2026-03-01', status: 'PRESENT' }],
    results: [{ resultId: 'result-1', assessmentTitle: 'Science', score: 18, maximumScore: 20, percentage: 90 }],
    achievements: [{ achievementId: 'achievement-1', title: 'Curiosity award', category: 'Academic' }],
  })
})

describe('learning workspace', () => {
  it('shows only the signed-in student learning records', async () => {
    getMyLearning.mockResolvedValue({
      institutions: [{
        institutionId: 'institution-1',
        institutionName: 'North Campus',
        institutionType: 'SCHOOL',
        organizationName: 'North Academy',
      }],
      attendance: [{
        classId: 'class-1',
        className: 'Grade 8',
        date: '2026-03-01',
        status: 'PRESENT',
        organizationName: 'North Academy',
        institutionName: 'North Campus',
      }],
      results: [{
        resultId: 'result-1',
        className: 'Grade 8',
        assessmentTitle: 'Science',
        score: 18,
        maximumScore: 20,
        percentage: 90,
        organizationName: 'North Academy',
        institutionName: 'North Campus',
      }],
      achievements: [{
        achievementId: 'achievement-1',
        className: 'Grade 8',
        title: 'Curiosity award',
        category: 'Academic',
        date: '2026-03-02',
        organizationName: 'North Academy',
        institutionName: 'North Campus',
      }],
    })

    render(<LearningWorkspace authContext={{ username: 'student.one', roles: ['ROLE_STUDENT'] }} />)

    expect(await screen.findByText('Science')).toBeTruthy()
    expect(screen.getByText('Curiosity award')).toBeTruthy()
    expect(screen.getByText(/PRESENT/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'My organizations & institutions' })).toBeTruthy()
    expect(screen.getAllByText('North Academy · North Campus')).toHaveLength(3)
    expect(screen.getByText('SCHOOL')).toBeTruthy()
    expect(getMyLearning).toHaveBeenCalledOnce()
    expect(listAssignedClasses).not.toHaveBeenCalled()
    expect(listOrganizationClasses).not.toHaveBeenCalled()
  })

  it('lets a teacher inspect students and save attendance for an assigned class', async () => {
    render(<LearningWorkspace authContext={{ username: 'teacher.one', roles: ['ROLE_TEACHER'] }} />)

    await screen.findByRole('heading', { name: 'Students', level: 2 })
    expect(screen.getByRole('option', {
      name: 'Grade 8 · North Campus · Class teacher: Division A · Mathematics',
    })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: /Student One/ })[1])
    expect(await screen.findByText(/Curiosity award/)).toBeTruthy()
    expect(getStudentClassDetails).toHaveBeenCalledWith('class-1', 'student-1')

    fireEvent.change(screen.getByLabelText('Attendance for Student One'), { target: { value: 'PRESENT' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save attendance' }))
    await waitFor(() => expect(saveClassAttendance).toHaveBeenCalledWith(
      'class-1',
      expect.any(String),
      [{ studentId: 'student-1', status: 'PRESENT' }],
    ))
    expect(await screen.findByRole('status')).toBeTruthy()
  })

  it('loads institution administrator dashboards only from an authorized institution', async () => {
    render(<LearningWorkspace authContext={{
      username: 'institution.admin',
      roles: ['ROLE_INSTITUTION_ADMIN'],
      activeOrganizationId: null,
      organizations: [{
        organizationId: 'org-1',
        institutions: [{
          institutionId: 'institution-1',
          name: 'North Campus',
          roles: ['ROLE_INSTITUTION_ADMIN'],
        }],
      }],
    }} />)

    expect(await screen.findByRole('heading', { name: 'Students', level: 2 })).toBeTruthy()
    expect(listInstitutionLearningClasses).toHaveBeenCalledWith('institution-1')
    expect(listOrganizationClasses).not.toHaveBeenCalled()
    expect(listAssignedClasses).not.toHaveBeenCalled()
  })

  it('supports assessment result and achievement management for the assigned class', async () => {
    const assessment = {
      assessmentId: 'assessment-1',
      title: 'Science quiz',
      date: '2026-03-01',
      maximumScore: 20,
    }
    const achievement = {
      achievementId: 'achievement-1',
      title: 'Curiosity award',
      className: 'Grade 8',
      date: '2026-03-02',
      category: 'Academic',
      studentName: 'Student One',
    }
    createClassAssessment.mockResolvedValue(assessment)
    createStudentAchievement.mockResolvedValue(achievement)
    listClassAssessments.mockResolvedValueOnce([]).mockResolvedValueOnce([assessment])
    listClassAchievements.mockResolvedValueOnce([]).mockResolvedValueOnce([achievement])

    render(<LearningWorkspace authContext={{ username: 'teacher.one', roles: ['ROLE_TEACHER'] }} />)
    await screen.findByText('Top performers')
    expect(screen.getByText('92%')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Assessment title'), { target: { value: 'Science quiz' } })
    fireEvent.change(screen.getByLabelText('Maximum score'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create assessment' }))
    await screen.findByText('Science quiz')

    fireEvent.change(screen.getAllByLabelText('Student')[0], { target: { value: 'student-1' } })
    fireEvent.change(screen.getByLabelText('Score'), { target: { value: '18' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save result' }))
    await waitFor(() => expect(saveAssessmentResults).toHaveBeenCalledWith(
      'class-1',
      'assessment-1',
      [{ studentId: 'student-1', score: 18, feedback: null }],
    ))

    fireEvent.change(screen.getAllByLabelText('Student')[1], { target: { value: 'student-1' } })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Curiosity award' } })
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Academic' } })
    fireEvent.click(screen.getByRole('button', { name: 'Record achievement' }))
    await waitFor(() => expect(createStudentAchievement).toHaveBeenCalledWith(
      'class-1',
      expect.objectContaining({ studentId: 'student-1', title: 'Curiosity award', category: 'Academic' }),
    ))
    expect(await screen.findByText('Curiosity award')).toBeTruthy()
  })

  it('persists dashboard visualization choices for the signed-in user', async () => {
    render(<LearningWorkspace authContext={{ username: 'teacher.one', roles: ['ROLE_TEACHER'] }} />)
    await screen.findByRole('heading', { name: 'Students', level: 2 })

    fireEvent.change(screen.getByLabelText('Average performance visualization'), {
      target: { value: 'gauge' },
    })

    await waitFor(() => expect(JSON.parse(
      window.localStorage.getItem('classpilot.learning.widgets.teacher.one'),
    )['Average performance']).toBe('gauge'))
    expect(screen.getByText('84.0%')).toBeTruthy()
  })
})
