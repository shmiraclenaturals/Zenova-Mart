import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Circle,
  Clock,
  GraduationCap,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  COURSE_CATEGORIES,
  COURSES,
  CourseCategory,
  CourseItem,
} from '../data/editorialContent';
import { DEFAULT_STORE_CONFIG, StoreConfig } from '../types';
import { buildWhatsAppSupportUrl, toIntlWhatsApp } from '../utils/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

interface CoursePageProps {
  storeConfig?: StoreConfig;
  onBackToStore: () => void;
  onShopCategory: (categoryName: string) => void;
  onOpenContact: () => void;
}

const PROGRESS_STORAGE_KEY = 'zenova_course_progress_v1';

export const CoursePage: React.FC<CoursePageProps> = ({
  storeConfig = DEFAULT_STORE_CONFIG,
  onBackToStore,
  onShopCategory,
  onOpenContact,
}) => {
  const brand = (storeConfig.brandName || 'Zenova Mart').trim();
  const primaryWaIntl = toIntlWhatsApp(storeConfig.primaryWhatsapp);

  const [selectedCategory, setSelectedCategory] = useState<'All' | CourseCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeLessonIndex, setActiveLessonIndex] = useState(0);

  const [completedLessons, setCompletedLessons] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(PROGRESS_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(completedLessons));
    } catch {
      // ignore storage write errors
    }
  }, [completedLessons]);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return COURSES.filter((course) => {
      const catMatch = selectedCategory === 'All' || course.category === selectedCategory;
      const textMatch =
        !q ||
        course.title.toLowerCase().includes(q) ||
        course.subtitle.toLowerCase().includes(q) ||
        course.category.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [selectedCategory, searchQuery]);

  const activeCourse: CourseItem | undefined = useMemo(
    () => COURSES.find((c) => c.id === activeCourseId),
    [activeCourseId]
  );

  const openCourse = (courseId: string) => {
    setActiveCourseId(courseId);
    setActiveLessonIndex(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleLessonComplete = (lessonId: string) => {
    setCompletedLessons((prev) => ({
      ...prev,
      [lessonId]: !prev[lessonId],
    }));
  };

  const getCourseProgress = (course: CourseItem) => {
    const done = course.lessons.filter((l) => Boolean(completedLessons[l.id])).length;
    const total = course.lessons.length;
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;
    return { done, total, percent };
  };

  const activeLesson = activeCourse
    ? activeCourse.lessons[Math.min(activeLessonIndex, activeCourse.lessons.length - 1)]
    : undefined;

  return (
    <main className="flex-1 bg-[#F6F6F6]">
      {/* Breadcrumb Bar */}
      <div className="bg-white border-b border-neutral-200">
        <div className="max-w-[1440px] mx-auto px-4 py-3 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-neutral-500 min-w-0">
            <button
              type="button"
              onClick={onBackToStore}
              className="hover:text-[#FB7701] font-medium cursor-pointer shrink-0"
            >
              Home
            </button>
            <span>/</span>
            <button
              type="button"
              onClick={() => setActiveCourseId(null)}
              className={`cursor-pointer shrink-0 ${
                activeCourse ? 'hover:text-[#FB7701] font-medium' : 'font-semibold text-neutral-900'
              }`}
            >
              Courses
            </button>
            {activeCourse && (
              <>
                <span>/</span>
                <span className="font-semibold text-neutral-900 truncate">
                  {activeCourse.title}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (activeCourse) {
                setActiveCourseId(null);
              } else {
                onBackToStore();
              }
            }}
            className="inline-flex items-center gap-1.5 font-semibold text-neutral-800 hover:text-[#FB7701] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {activeCourse ? 'All Courses' : 'Back to Storefront'}
          </button>
        </div>
      </div>

      {activeCourse && activeLesson ? (
        /* Interactive Course Workspace */
        <div className="max-w-[1440px] mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Syllabus */}
          <aside className="lg:col-span-4 bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-neutral-200 space-y-2">
              <p className="text-xs text-neutral-500">
                {activeCourse.category} · {activeCourse.level}
              </p>
              <h1 className="text-base font-bold text-neutral-950 leading-snug">
                {activeCourse.title}
              </h1>
              {(() => {
                const { done, total, percent } = getCourseProgress(activeCourse);
                return (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-600">Progress</span>
                      <span className="font-mono-num font-bold text-neutral-900">
                        {done}/{total} lessons ({percent}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full bg-[#FB7701] transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="divide-y divide-neutral-100">
              {activeCourse.lessons.map((lesson, idx) => {
                const isSelected = idx === activeLessonIndex;
                const isDone = Boolean(completedLessons[lesson.id]);
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => setActiveLessonIndex(idx)}
                    className={`w-full p-4 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-orange-50/70' : 'hover:bg-neutral-50'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-neutral-300 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs font-bold leading-snug ${
                          isSelected ? 'text-[#C94500]' : 'text-neutral-900'
                        }`}
                      >
                        0{idx + 1}. {lesson.title}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-0.5 font-mono-num">
                        {lesson.duration}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right: Active Lesson Content */}
          <section className="lg:col-span-8 bg-white border border-neutral-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
              <span>
                Lesson 0{activeLessonIndex + 1} of 0{activeCourse.lessons.length} ·{' '}
                <span className="font-mono-num">{activeLesson.duration}</span>
              </span>
              <span>Instructor: {activeCourse.instructor}</span>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-neutral-950">
                {activeLesson.title}
              </h2>
              <p className="text-sm text-neutral-600 leading-relaxed">{activeLesson.summary}</p>
            </div>

            <div className="border-t border-neutral-200 pt-5 space-y-4">
              {activeLesson.content.map((para, pIdx) => (
                <p
                  key={pIdx}
                  className="text-sm sm:text-[15px] text-neutral-800 leading-relaxed max-w-[70ch]"
                >
                  {para}
                </p>
              ))}
            </div>

            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-1">
              <p className="text-xs font-bold text-neutral-900">Action Checklist</p>
              <p className="text-xs sm:text-[13px] text-neutral-700 leading-relaxed">
                {activeLesson.actionStep}
              </p>
            </div>

            {/* Lesson Navigation & Completion */}
            <div className="pt-4 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => toggleLessonComplete(activeLesson.id)}
                className={`min-h-[42px] px-5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  completedLessons[activeLesson.id]
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-[#111111] hover:bg-neutral-800 text-white'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {completedLessons[activeLesson.id]
                  ? 'Completed (Click to Undo)'
                  : 'Mark Lesson Complete'}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {activeLessonIndex < activeCourse.lessons.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setActiveLessonIndex((prev) => prev + 1)}
                    className="min-h-[42px] px-5 py-2 rounded-full bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Next Lesson
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                {activeCourse.shopCategory && (
                  <button
                    type="button"
                    onClick={() => onShopCategory(activeCourse.shopCategory!)}
                    className="min-h-[42px] px-4 py-2 rounded-full border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-[#FB7701]" />
                    Shop Related Gear
                  </button>
                )}

                <a
                  href={buildWhatsAppSupportUrl(
                    primaryWaIntl,
                    `Course Question: ${activeCourse.title}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-4 py-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <WhatsAppIcon className="w-4 h-4" />
                  Ask Tutor on WhatsApp
                </a>
              </div>
            </div>
          </section>
        </div>
      ) : (
        /* Course Catalog View */
        <>
          <section className="bg-gradient-to-r from-[#111111] via-[#1C1C1C] to-[#262626] text-white">
            <div className="max-w-[1440px] mx-auto px-4 py-10 md:py-12 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <p className="text-xs font-semibold text-orange-300 inline-flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4" />
                  {brand} Academy · Free Practical Mini-Courses
                </p>
                <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-balance">
                  Learn COD e-commerce, smart tech setup &amp; home organization.
                </h1>
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Self-paced micro-courses built for Pakistani online sellers, families, and
                  shoppers—track your progress lesson by lesson at zero cost.
                </p>
              </div>

              <div className="w-full lg:w-80">
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search courses..."
                    aria-label="Search courses"
                    className="w-full h-10 pl-9 pr-9 rounded-lg border border-neutral-700 bg-neutral-900 text-xs text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#FB7701]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear course search"
                      className="absolute right-2.5 text-neutral-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          <div className="max-w-[1440px] mx-auto px-4 py-8 space-y-6">
            {/* Course Category Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              {COURSE_CATEGORIES.map((cat) => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FB7701] text-white'
                        : 'bg-white border border-neutral-200 text-neutral-700 hover:border-neutral-900'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {filteredCourses.length === 0 ? (
              <div className="bg-white border border-neutral-200 rounded-2xl p-10 text-center space-y-3">
                <p className="text-sm font-bold text-neutral-900">
                  No courses matched your filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 rounded-full bg-[#FB7701] text-white text-xs font-bold cursor-pointer"
                >
                  Show All Courses
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredCourses.map((course) => {
                  const { done, total, percent } = getCourseProgress(course);
                  return (
                    <div
                      key={course.id}
                      className="bg-white border border-neutral-200 rounded-2xl overflow-hidden flex flex-col sm:flex-row hover:border-neutral-900 transition-colors"
                    >
                      <div className="sm:w-48 h-48 sm:h-auto bg-neutral-100 shrink-0 overflow-hidden">
                        <img
                          src={course.coverImage}
                          alt={course.title}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 p-5 flex flex-col justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                            <span className="font-semibold text-[#C94500]">{course.category}</span>
                            <span aria-hidden="true">·</span>
                            <span>{course.level}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {course.totalDuration}
                            </span>
                          </div>

                          <h2 className="text-base font-bold text-neutral-950 leading-snug">
                            {course.title}
                          </h2>

                          <p className="text-xs text-neutral-600 leading-relaxed line-clamp-2">
                            {course.subtitle}
                          </p>
                        </div>

                        <div className="space-y-3">
                          {done > 0 && (
                            <div className="space-y-1">
                              <div className="flex justify-between text-[11px] text-neutral-600">
                                <span>Lesson Progress</span>
                                <span className="font-mono-num font-bold text-emerald-700">
                                  {done}/{total} ({percent}%)
                                </span>
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                                <div
                                  className="h-full bg-emerald-600"
                                  style={{ width: `${percent}%` }}
                                />
                              </div>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-100">
                            <span className="text-[11px] text-neutral-500">
                              Free Access · {course.instructor}
                            </span>
                            <button
                              type="button"
                              onClick={() => openCourse(course.id)}
                              className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                            >
                              <BookOpenCheck className="w-3.5 h-3.5" />
                              {done > 0 ? 'Continue' : 'Start Course'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Reseller / Coaching Inquiry Strip */}
            <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-neutral-900">
                  Interested in Wholesale Supply or Team E-Commerce Training?
                </p>
                <p className="text-xs text-neutral-600">
                  Reach out via our Contact page for bulk pricing and Pakistan COD seller guidance.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenContact}
                className="min-h-[42px] px-5 py-2 rounded-full bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                Contact Our Team
              </button>
            </div>
          </div>
        </>
      )}
    </main>
  );
};
