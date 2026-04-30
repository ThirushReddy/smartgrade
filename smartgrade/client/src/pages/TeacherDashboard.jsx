import React, { useState, useEffect } from 'react';
import { teacherAPI } from '../api';
import Navbar from '../components/Navbar';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

const TeacherDashboard = () => {
  const [exams, setExams] = useState([]);
  const [students, setStudents] = useState([]);
  const [showCreateExam, setShowCreateExam] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [showContexts, setShowContexts] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [selectedExam, setSelectedExam] = useState(null);
  const [contextsData, setContextsData] = useState(null);
  const [loadingContexts, setLoadingContexts] = useState(false);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewStudent, setReviewStudent] = useState(null);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const [examForm, setExamForm] = useState({
    subject: '',
    topic: '',
    class_name: '',
    num_questions: 1,
    questions: [''],
    pdf_file: null,
  });

  const [uploadForm, setUploadForm] = useState({
    student_id: '',
    file: null,
  });

  useEffect(() => {
    loadExams();
  }, []);

  const loadExams = async () => {
    try {
      const response = await teacherAPI.getExams();
      setExams(response.data);
    } catch (error) {
      console.error('Error loading exams:', error);
    }
  };

  const loadStudents = async (className) => {
    try {
      const response = await teacherAPI.getStudents(className);
      setStudents(response.data);
    } catch (error) {
      console.error('Error loading students:', error);
    }
  };

  const handleCreateExam = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      if (!examForm.pdf_file) {
        setMessage({ type: 'error', text: 'Please upload PDF reference material' });
        setLoading(false);
        return;
      }

      // Validate all questions are filled
      const emptyQuestions = examForm.questions.filter(q => !q.trim());
      if (emptyQuestions.length > 0) {
        setMessage({ type: 'error', text: 'Please fill in all question fields' });
        setLoading(false);
        return;
      }

      const formData = new FormData();
      formData.append('subject', examForm.subject);
      formData.append('topic', examForm.topic);
      formData.append('class_name', examForm.class_name);
      formData.append('num_questions', examForm.num_questions);
      formData.append('questions', JSON.stringify(examForm.questions));
      formData.append('pdf_file', examForm.pdf_file);

      const response = await teacherAPI.createExam(formData);
      const newExam = response.data;
      
      setMessage({ 
        type: 'success', 
        text: `Exam created! Processing contexts in background (Job ID: ${newExam.processing_job_id})...` 
      });
      setShowCreateExam(false);
      setExamForm({
        subject: '',
        topic: '',
        class_name: '',
        num_questions: 1,
        questions: [''],
        pdf_file: null,
      });
      loadExams();
      
      // Poll for status updates
      pollExamStatus(newExam.id);
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.detail || 'Failed to create exam',
      });
    } finally {
      setLoading(false);
    }
  };

  const pollExamStatus = async (examId, attempts = 0) => {
    if (attempts >= 20) return; // Stop after 20 attempts (2 minutes)
    
    try {
      const response = await teacherAPI.getExamStatus(examId);
      const { processing_status } = response.data;
      
      if (processing_status === 'completed') {
        setMessage({ 
          type: 'success', 
          text: 'Exam contexts extraction completed! You can now view contexts.' 
        });
        loadExams();
      } else if (processing_status.startsWith('failed')) {
        setMessage({ 
          type: 'error', 
          text: `Context extraction failed: ${processing_status}` 
        });
        loadExams();
      } else if (processing_status === 'processing' || processing_status === 'queued') {
        // Continue polling
        setTimeout(() => pollExamStatus(examId, attempts + 1), 6000); // Poll every 6 seconds
      }
    } catch (error) {
      console.error('Error polling status:', error);
    }
  };

  const handleViewContexts = async (exam) => {
    setSelectedExam(exam);
    setLoadingContexts(true);
    setShowContexts(true);
    setContextsData(null);

    try {
      const response = await teacherAPI.getExamContexts(exam.id);
      setContextsData(response.data);
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.detail || 'Failed to load contexts',
      });
      setShowContexts(false);
    } finally {
      setLoadingContexts(false);
    }
  };

  const handleViewAnalytics = async (exam) => {
    setSelectedExam(exam);
    setLoadingAnalytics(true);
    setShowAnalytics(true);
    setAnalyticsData(null);

    try {
      const response = await teacherAPI.getClassAnalytics(exam.id);
      setAnalyticsData(response.data);
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.detail || 'Failed to load class analytics',
      });
      setShowAnalytics(false);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  const refreshAnalytics = async () => {
    if (!selectedExam) return;
    try {
      const response = await teacherAPI.getClassAnalytics(selectedExam.id);
      setAnalyticsData(response.data);
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.detail || 'Failed to refresh class analytics',
      });
    }
  };

  const handleNumQuestionsChange = (num) => {
    const count = parseInt(num) || 1;
    const newQuestions = Array(count).fill('').map((_, i) => examForm.questions[i] || '');
    setExamForm({
      ...examForm,
      num_questions: count,
      questions: newQuestions
    });
  };

  const handleQuestionChange = (index, value) => {
    const newQuestions = [...examForm.questions];
    newQuestions[index] = value;
    setExamForm({ ...examForm, questions: newQuestions });
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!uploadForm.file || !uploadForm.student_id) {
      setMessage({ type: 'error', text: 'Please select a student and file' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      await teacherAPI.uploadAnswerSheet(
        selectedExam.id,
        uploadForm.student_id,
        uploadForm.file
      );
      setMessage({ type: 'success', text: 'Answer sheet processed successfully!' });
      setUploadForm({ student_id: '', file: null });
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.detail || 'Failed to upload answer sheet',
      });
    } finally {
      setLoading(false);
    }
  };

  const openUploadModal = (exam) => {
    setSelectedExam(exam);
    setShowUpload(true);
    loadStudents(exam.class_name);
  };

  const getStatusBadge = (status) => {
    if (status === 'evaluated') {
      return 'bg-green-100 text-green-800';
    }
    if (status === 'submitted') {
      return 'bg-yellow-100 text-yellow-800';
    }
    return 'bg-gray-100 text-gray-800';
  };

  const getGradeBadge = (grade) => {
    const colors = {
      'A+': 'text-green-600 bg-green-100',
      'A': 'text-green-600 bg-green-100',
      'B': 'text-blue-600 bg-blue-100',
      'C': 'text-yellow-600 bg-yellow-100',
      'D': 'text-orange-600 bg-orange-100',
      'F': 'text-red-600 bg-red-100',
    };
    return colors[grade] || 'text-gray-600 bg-gray-100';
  };

  const getReevaluationBadge = (status) => {
    if (status === 'pending') return 'bg-yellow-100 text-yellow-800';
    if (status === 'approved') return 'bg-green-100 text-green-800';
    if (status === 'rejected') return 'bg-red-100 text-red-800';
    return 'bg-gray-100 text-gray-800';
  };

  const openReviewModal = (student) => {
    setReviewStudent(student);
    setReviewComment('');
    setShowReviewModal(true);
  };

  const handleReviewAction = async (action) => {
    if (!reviewStudent || !selectedExam) return;
    if (action === 'reject' && !reviewComment.trim()) {
      setMessage({ type: 'error', text: 'Review comment is required for rejection.' });
      return;
    }
    if (action === 'approve') {
      const confirmed = window.confirm(
        'Approve this reevaluation and re-run grading for the student?'
      );
      if (!confirmed) {
        return;
      }
    }

    setReviewLoading(true);
    setMessage({ type: '', text: '' });

    try {
      await teacherAPI.reviewReevaluation(selectedExam.id, reviewStudent.id, {
        action,
        comment: reviewComment.trim() || undefined,
      });
      setShowReviewModal(false);
      setReviewStudent(null);
      setReviewComment('');
      await refreshAnalytics();
      setMessage({ type: 'success', text: `Reevaluation ${action}d successfully.` });
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.detail || 'Failed to review reevaluation request',
      });
    } finally {
      setReviewLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Teacher Dashboard</h1>
            <p className="text-gray-600 mt-1">Manage exams and student submissions</p>
          </div>
          <button
            onClick={() => setShowCreateExam(true)}
            className="btn-primary"
          >
            + Create New Exam
          </button>
        </div>

        {/* Message */}
        {message.text && (
          <div
            className={`mb-6 p-4 rounded-lg ${
              message.type === 'success'
                ? 'bg-green-100 text-green-800'
                : 'bg-red-100 text-red-800'
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Exams List */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {exams.map((exam) => (
            <div key={exam.id} className="card hover:shadow-lg transition-shadow">
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                {exam.subject}
              </h3>
              <p className="text-gray-600 mb-4">{exam.topic}</p>
              <div className="space-y-2 text-sm text-gray-500 mb-4">
                <p>Class: {exam.class_name}</p>
                <p>Questions: {exam.num_questions}</p>
                <p>
                  Created: {new Date(exam.created_at).toLocaleDateString()}
                </p>
                {exam.processing_status && (
                  <div className="mt-2">
                    <p className="font-medium">Processing Status:</p>
                    <span className={`inline-block px-2 py-1 rounded text-xs ${
                      exam.processing_status === 'completed' ? 'bg-green-100 text-green-800' :
                      exam.processing_status === 'processing' ? 'bg-blue-100 text-blue-800' :
                      exam.processing_status === 'queued' ? 'bg-yellow-100 text-yellow-800' :
                      'bg-red-100 text-red-800'
                    }`}>
                      {exam.processing_status}
                    </span>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                {exam.processing_status === 'completed' && (
                  <button
                    onClick={() => handleViewContexts(exam)}
                    className="w-full btn-secondary"
                  >
                    📊 View Question Contexts
                  </button>
                )}
                <button
                  onClick={() => handleViewAnalytics(exam)}
                  className="w-full btn-secondary"
                >
                  📈 View Class Analytics
                </button>
                <button
                  onClick={() => openUploadModal(exam)}
                  className="w-full btn-primary"
                >
                  Upload Answer Sheet
                </button>
              </div>
            </div>
          ))}
        </div>

        {exams.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-500 text-lg">No exams created yet</p>
            <button
              onClick={() => setShowCreateExam(true)}
              className="mt-4 btn-primary"
            >
              Create Your First Exam
            </button>
          </div>
        )}
      </div>

      {/* Create Exam Modal */}
      {showCreateExam && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-8 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-2xl font-bold mb-6">Create New Exam</h2>
            <form onSubmit={handleCreateExam} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={examForm.subject}
                  onChange={(e) =>
                    setExamForm({ ...examForm, subject: e.target.value })
                  }
                  required
                  className="input-field"
                  placeholder="e.g., Biology"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Topic
                </label>
                <input
                  type="text"
                  value={examForm.topic}
                  onChange={(e) =>
                    setExamForm({ ...examForm, topic: e.target.value })
                  }
                  required
                  className="input-field"
                  placeholder="e.g., Unit Test 1"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Class Name
                </label>
                <input
                  type="text"
                  value={examForm.class_name}
                  onChange={(e) =>
                    setExamForm({ ...examForm, class_name: e.target.value })
                  }
                  required
                  className="input-field"
                  placeholder="e.g., Class 10A"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Number of Questions
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={examForm.num_questions}
                  onChange={(e) => handleNumQuestionsChange(e.target.value)}
                  required
                  className="input-field"
                  placeholder="Enter number of questions"
                />
                <p className="text-xs text-gray-500 mt-1">
                  This will generate {examForm.num_questions} question field(s) below
                </p>
              </div>

              <div className="border-2 border-dashed border-indigo-300 rounded-lg p-4 bg-indigo-50">
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  📝 Questions
                </label>
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {examForm.questions.map((question, index) => (
                    <div key={index}>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Question {index + 1}
                      </label>
                      <textarea
                        value={question}
                        onChange={(e) => handleQuestionChange(index, e.target.value)}
                        required
                        className="input-field min-h-[80px]"
                        placeholder={`Enter question ${index + 1}...`}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  📖 Reference Material (PDF)
                </label>
                <div className="border-2 border-dashed border-green-300 rounded-lg p-4 bg-green-50">
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (file) {
                        if (file.type !== 'application/pdf') {
                          setMessage({ type: 'error', text: 'Please select a PDF file' });
                          e.target.value = '';
                          return;
                        }
                        setExamForm({ ...examForm, pdf_file: file });
                        setMessage({ type: '', text: '' });
                      }
                    }}
                    required
                    className="input-field"
                  />
                  <p className="text-sm text-gray-600 mt-2">
                    <strong>Upload the reference material PDF.</strong>
                    <br />
                    This will be used to grade student answers and power the AI chatbot.
                  </p>
                  {examForm.pdf_file && (
                    <p className="text-sm text-green-700 font-medium mt-2">
                      ✓ Selected: {examForm.pdf_file.name}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex space-x-4">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 btn-primary disabled:opacity-50"
                >
                  {loading ? 'Creating...' : 'Create Exam'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateExam(false)}
                  className="flex-1 btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Answer Sheet Modal */}
      {showUpload && selectedExam && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-8 max-w-md w-full mx-4">
            <h2 className="text-2xl font-bold mb-6">Upload Answer Sheet</h2>
            <p className="text-gray-600 mb-4">
              Exam: {selectedExam.subject} - {selectedExam.topic}
            </p>
            <form onSubmit={handleUpload} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Select Student
                </label>
                <select
                  value={uploadForm.student_id}
                  onChange={(e) =>
                    setUploadForm({ ...uploadForm, student_id: e.target.value })
                  }
                  required
                  className="input-field"
                >
                  <option value="">Choose a student...</option>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.full_name} ({student.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Answer Sheet (PDF/Image)
                </label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) =>
                    setUploadForm({ ...uploadForm, file: e.target.files[0] })
                  }
                  required
                  className="input-field"
                />
              </div>

              <div className="flex space-x-4">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 btn-primary disabled:opacity-50"
                >
                  {loading ? 'Processing...' : 'Upload & Process'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowUpload(false);
                    setUploadForm({ student_id: '', file: null });
                  }}
                  className="flex-1 btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </form>
            {loading && (
              <p className="text-sm text-gray-500 mt-4 text-center">
                Processing with OCR and AI grading... This may take a minute.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Class Analytics Modal */}
      {showAnalytics && selectedExam && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-8 max-w-5xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h2 className="text-2xl font-bold">Class Analytics</h2>
                <p className="text-gray-600">
                  {selectedExam.subject} - {selectedExam.topic} ({selectedExam.class_name})
                </p>
              </div>
              <button
                onClick={() => setShowAnalytics(false)}
                className="btn-secondary"
              >
                Close
              </button>
            </div>

            {loadingAnalytics && (
              <div className="text-center py-10 text-gray-500">Loading analytics...</div>
            )}

            {!loadingAnalytics && analyticsData && (
              <div className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="card">
                    <p className="text-sm text-gray-600">Total Students</p>
                    <p className="text-3xl font-bold text-primary-600">
                      {analyticsData.stats.total_students}
                    </p>
                  </div>
                  <div className="card">
                    <p className="text-sm text-gray-600">Submitted</p>
                    <p className="text-3xl font-bold text-blue-600">
                      {analyticsData.stats.submitted_count}
                    </p>
                  </div>
                  <div className="card">
                    <p className="text-sm text-gray-600">Evaluated</p>
                    <p className="text-3xl font-bold text-green-600">
                      {analyticsData.stats.evaluated_count}
                    </p>
                  </div>
                  <div className="card">
                    <p className="text-sm text-gray-600">Not Submitted</p>
                    <p className="text-3xl font-bold text-orange-600">
                      {analyticsData.stats.not_submitted_count}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="card">
                    <h3 className="text-lg font-semibold mb-4">Score Distribution (%)</h3>
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={analyticsData.stats.score_distribution || []}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="range" />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#0ea5e9" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="card">
                    <h3 className="text-lg font-semibold mb-4">Grade Distribution</h3>
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart
                        data={Object.entries(analyticsData.stats.grade_distribution || {}).map(
                          ([grade, count]) => ({ grade, count })
                        )}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="grade" />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#22c55e" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="card">
                  <h3 className="text-lg font-semibold mb-4">Class Performance Summary</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-gray-600">Average Score</p>
                      <p className="text-xl font-bold">
                        {analyticsData.stats.average_score}/{analyticsData.total_marks}
                      </p>
                      <p className="text-gray-500">
                        {analyticsData.stats.average_percentage}% average
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-600">Highest Score</p>
                      <p className="text-xl font-bold">
                        {analyticsData.stats.highest_score ?? 'N/A'}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-600">Lowest Score</p>
                      <p className="text-xl font-bold">
                        {analyticsData.stats.lowest_score ?? 'N/A'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <h3 className="text-lg font-semibold mb-4">Student Submission Status</h3>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="text-left text-gray-500">
                          <th className="py-2 pr-4">Student</th>
                          <th className="py-2 pr-4">Email</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 pr-4">Score</th>
                          <th className="py-2">Grade</th>
                          <th className="py-2">Reevaluation</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analyticsData.students.map((student) => (
                          <tr key={student.id} className="border-t border-gray-100">
                            <td className="py-3 pr-4 font-medium text-gray-900">
                              {student.full_name}
                            </td>
                            <td className="py-3 pr-4 text-gray-600">{student.email}</td>
                            <td className="py-3 pr-4">
                              <span
                                className={`inline-block px-2 py-1 rounded text-xs font-medium ${getStatusBadge(
                                  student.status
                                )}`}
                              >
                                {student.status === 'evaluated'
                                  ? 'Evaluated'
                                  : student.status === 'submitted'
                                  ? 'Submitted'
                                  : 'Not Submitted'}
                              </span>
                            </td>
                            <td className="py-3 pr-4 text-gray-700">
                              {student.score ?? 'N/A'}
                            </td>
                            <td className="py-3">
                              {student.grade ? (
                                <span
                                  className={`inline-block px-2 py-1 rounded text-xs font-medium ${getGradeBadge(
                                    student.grade
                                  )}`}
                                >
                                  {student.grade}
                                </span>
                              ) : (
                                'N/A'
                              )}
                            </td>
                            <td className="py-3">
                              <div className="flex items-center space-x-2">
                                <span
                                  className={`inline-block px-2 py-1 rounded text-xs font-medium ${getReevaluationBadge(
                                    student.reevaluation_status || 'none'
                                  )}`}
                                >
                                  {student.reevaluation_status || 'none'}
                                </span>
                                {student.reevaluation_status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => openReviewModal(student)}
                                    className="text-primary-600 hover:text-primary-700 text-xs font-medium"
                                  >
                                    Review
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showReviewModal && reviewStudent && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-lg w-full mx-4">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold">Reevaluation Review</h3>
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="text-gray-500 hover:text-gray-700 text-2xl"
              >
                x
              </button>
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <p className="text-gray-600">Student</p>
                <p className="font-medium text-gray-900">{reviewStudent.full_name}</p>
                <p className="text-gray-500">{reviewStudent.email}</p>
              </div>
              <div>
                <p className="text-gray-600">Request Comment</p>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-gray-700">
                  {reviewStudent.reevaluation_request_comment || 'No comment provided.'}
                </div>
              </div>
              <div>
                <label className="block text-gray-600 mb-1">Review Comment (optional)</label>
                <textarea
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="input-field min-h-[100px]"
                  placeholder="Add a note for the student..."
                />
              </div>
            </div>

            <div className="mt-5 flex space-x-3">
              <button
                type="button"
                className="btn-primary"
                onClick={() => handleReviewAction('approve')}
                disabled={reviewLoading}
              >
                {reviewLoading ? 'Processing...' : 'Approve & Reevaluate'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => handleReviewAction('reject')}
                disabled={reviewLoading}
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Contexts Modal */}
      {showContexts && selectedExam && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-8 max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-2xl font-bold">Question Contexts</h2>
                <p className="text-gray-600 mt-1">
                  {selectedExam.subject} - {selectedExam.topic}
                </p>
              </div>
              <button
                onClick={() => {
                  setShowContexts(false);
                  setContextsData(null);
                }}
                className="text-gray-500 hover:text-gray-700 text-3xl"
              >
                ×
              </button>
            </div>

            {loadingContexts ? (
              <div className="text-center py-12">
                <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
                <p className="text-gray-600 mt-4">Loading contexts...</p>
              </div>
            ) : contextsData ? (
              <div className="space-y-6">
                <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-6">
                  <p className="text-sm text-blue-700">
                    <strong>Job ID:</strong> {contextsData.exam_id}
                  </p>
                  <p className="text-sm text-blue-700 mt-1">
                    {contextsData.questions_and_contexts?.length || 0} question(s) processed
                  </p>
                </div>

                {contextsData.questions_and_contexts?.map((item, index) => (
                  <div key={index} className="border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow">
                    <div className="mb-4">
                      <span className="inline-block bg-indigo-100 text-indigo-800 text-xs font-semibold px-3 py-1 rounded-full">
                        Question {index + 1}
                      </span>
                      <h3 className="text-lg font-semibold text-gray-900 mt-3">
                        {item.question}
                      </h3>
                    </div>
                    
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-sm font-medium text-gray-700 mb-2">
                        📚 Extracted Context from PDF:
                      </p>
                      <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                        {item.context || 'No context found'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 text-gray-500">
                No context data available
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherDashboard;
