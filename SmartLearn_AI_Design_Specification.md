# SmartLearn AI --- Product & UI/UX Design Specification

**Document type:** Product design and implementation brief\
**Product:** SmartLearn AI\
**Version:** 1.0\
**Status:** Initial design specification

------------------------------------------------------------------------

## 1. Product vision

SmartLearn AI is an AI-powered learning platform that turns learning
materials into structured, active-recall study experiences.

A learner can provide a website URL, PDF, video URL, pasted text, or
their own notes. SmartLearn AI extracts the useful knowledge and
transforms it into:

-   Flashcard decks
-   Practice quizzes
-   Structured notes and summaries
-   Learning plans
-   Spaced-repetition review sessions
-   Progress and knowledge-retention insights

The product should feel like a polished learning workspace---not a
generic chatbot with a collection of buttons.

### Core product promise

**Bring your learning material. Get a complete study system.**

### Primary design goals

1.  Make adding learning material extremely simple.
2.  Make generated learning content easy to inspect and edit before
    saving.
3.  Make studying distraction-free.
4.  Make progress visible and meaningful.
5.  Keep AI assistance contextual, explainable, and controllable.
6.  Create a consistent experience across desktop, tablet, and mobile.

------------------------------------------------------------------------

## 2. Target users and key use cases

### Target users

-   Students preparing for school, college, or university exams.
-   Software engineers learning new technologies.
-   Professionals studying certifications and job-related subjects.
-   Self-directed learners who learn from articles, documentation, PDFs,
    and videos.
-   Language learners building vocabulary and practicing recall.

### Main user journeys

**Journey A --- Turn a website into flashcards**

1.  Sign in.
2.  Select **Create from source**.
3.  Paste a website URL.
4.  SmartLearn AI retrieves and processes the content.
5.  The learner reviews the extracted material.
6.  The learner chooses flashcards, quiz, notes, or a learning plan.
7.  AI generates the selected content.
8.  The learner edits or approves it.
9.  The result is saved to the library.
10. The learner starts studying.

**Journey B --- Study a PDF**

1.  Open the dashboard.
2.  Upload a PDF.
3.  See upload and processing progress.
4.  Review the detected title, sections, and page range.
5.  Choose a generation format and difficulty.
6.  Preview the generated content.
7.  Save the deck or quiz.
8.  Study and track progress.

**Journey C --- Follow a learning plan**

1.  Create a learning plan from a source or topic.
2.  Set a target date and daily study time.
3.  Receive a suggested sequence of lessons and reviews.
4.  Complete daily learning sessions.
5.  Review weak topics.
6.  See progress and adjust the plan.

------------------------------------------------------------------------

## 3. Information architecture

Use a persistent left sidebar on desktop and a compact navigation
pattern on mobile.

### Main navigation

  Navigation item   Purpose
  ----------------- ---------------------------------------------------
  Dashboard         Overview, continue learning, quick actions
  My Library        All sources, decks, quizzes, notes, and plans
  Flashcards        Browse and study flashcard decks
  Quizzes           Practice quizzes and results
  Learning Plans    Structured learning schedules
  Progress          Learning activity, retention, and topic insights
  Settings          Profile, preferences, notifications, integrations

### Global actions

-   **Create** --- opens a creation menu.
-   Search --- searches sources and generated learning content.
-   Notifications --- processing completion, reminders, and plan
    updates.
-   Profile menu --- account, preferences, help, and sign out.

### Recommended route structure

``` text
/
├── /login
├── /signup
├── /forgot-password
└── /app
    ├── /dashboard
    ├── /library
    │   ├── /sources/:sourceId
    │   └── /items/:itemId
    ├── /flashcards
    │   ├── /decks/:deckId
    │   └── /decks/:deckId/study
    ├── /quizzes
    │   ├── /:quizId
    │   └── /:quizId/results/:attemptId
    ├── /plans
    │   ├── /create
    │   └── /:planId
    ├── /progress
    └── /settings
```

------------------------------------------------------------------------

## 4. Visual design direction

### Overall look and feel

Create a calm, focused, premium educational SaaS interface.

The interface should communicate clarity, trust, intelligence, and
progress. Avoid childish school graphics, excessive gradients,
glassmorphism everywhere, oversized cards, and decorative elements that
compete with learning content.

### Design principles

Apply the CRAP principles consistently:

-   **Contrast:** Clear hierarchy between page titles, section headings,
    body text, secondary text, and actions.
-   **Repetition:** Reuse spacing, typography, button styles, card
    patterns, and status indicators.
-   **Alignment:** Use a consistent grid and align card edges, headings,
    controls, and content.
-   **Proximity:** Keep related actions and information together;
    separate unrelated sections with deliberate spacing.

### Suggested visual tokens

  -----------------------------------------------------------------------
  Token                   Suggested value         Usage
  ----------------------- ----------------------- -----------------------
  Primary                 `#5B5CE2`               Main actions, active
                                                  navigation, selected
                                                  states

  Primary hover           `#4849C8`               Hover state

  Accent                  `#18A999`               Positive progress and
                                                  success

  App background          `#F7F8FC`               Main workspace
                                                  background

  Surface                 `#FFFFFF`               Cards, menus, dialogs

  Main text               `#171923`               Headings and primary
                                                  content

  Secondary text          `#667085`               Supporting information

  Border                  `#E6E8EF`               Dividers and card
                                                  outlines

  Success                 `#16865B`               Completed states

  Warning                 `#B7791F`               Attention states

  Danger                  `#D64545`               Errors and destructive
                                                  actions
  -----------------------------------------------------------------------

Use color as a semantic system. Do not rely on color alone to
communicate status.

### Typography

Use **Inter** or **Geist Sans**.

Suggested desktop scale:

  Element                  Size     Weight
  ----------------- ----------- ----------
  Page title          28--32 px   650--700
  Section title       20--24 px        600
  Card title          16--18 px        600
  Body                14--16 px        400
  Supporting text     12--13 px        400
  Button                  14 px   550--600

Use comfortable line height and avoid long, full-width text blocks.

### Spacing and shape

-   Use a consistent 4 px spacing base.
-   Main content padding: 28--32 px on large desktop, 20--24 px on
    tablet, 16 px on mobile.
-   Card padding: 20--24 px.
-   Standard control height: 40--44 px.
-   Card radius: 12--16 px.
-   Input radius: 8--10 px.
-   Use subtle borders and restrained shadows.
-   Keep content width readable; do not stretch study content across
    very wide screens.

### Iconography

Use one consistent outline icon family, such as Lucide. Icons should
support labels, not replace important labels.

------------------------------------------------------------------------

## 5. Application shell

### Desktop layout

-   Fixed or sticky left sidebar: approximately 248 px wide.
-   Main workspace fills remaining width.
-   Top utility area contains breadcrumbs or page context, search,
    notifications, and profile.
-   Main content uses a centered max-width where appropriate.
-   Sidebar can collapse to an icon rail.

### Sidebar structure

**Top** - SmartLearn AI logo and wordmark - Workspace switcher, if
multi-workspace support is added later

**Navigation** - Dashboard - My Library - Flashcards - Quizzes -
Learning Plans - Progress

**Bottom** - Help and feedback - Settings - User profile

The active navigation item must be visually obvious without using an
excessively bright background.

### Mobile layout

-   Replace the desktop sidebar with a bottom navigation bar for the
    most important destinations.
-   Put secondary destinations inside a More menu.
-   Use full-screen study and quiz experiences.
-   Keep primary actions reachable with one hand.
-   Avoid dense multi-column dashboards on narrow screens.

------------------------------------------------------------------------

## 6. Screen-by-screen design specification

## 6.1 Authentication

### Sign-up and sign-in

Use a clean split layout on desktop:

-   Left: concise product statement and a tasteful learning-related
    visual.
-   Right: focused authentication form.

On mobile, show a single-column form.

Include: - Email - Password - Show/hide password - Forgot password -
Continue with supported OAuth providers, if configured - Link between
sign-in and sign-up - Clear validation and error messages

Do not show fake social login buttons for providers that are not
implemented.

------------------------------------------------------------------------

## 6.2 Dashboard

### Purpose

Help the learner understand what to do next within a few seconds.

### Layout

**Header** - Greeting: "Good morning" - Supporting line: "Ready to make
progress today?" - Primary action: **Create learning material**

**Continue learning** - One prominent card for the most recently opened
deck, quiz, or plan. - Show title, subject, progress, and a clear
Continue action.

**Quick create** - Website URL - Upload PDF - Add video - Paste text -
Start with a topic

**Your learning overview** - Study time this week - Cards reviewed -
Quiz accuracy - Active learning plans

**Upcoming reviews** - Due today - Overdue - Upcoming

**Recent activity** - Recently created decks, quizzes, notes, and
sources.

### Dashboard rules

-   Prioritize the next useful action over decorative statistics.
-   Show a useful empty state for new accounts.
-   Do not display fabricated activity or progress.
-   Every card should have a clear click target and meaningful
    destination.

------------------------------------------------------------------------

## 6.3 Create from source

This is one of the most important workflows in the product.

### Entry point

The **Create** action opens a creation page or modal with source
options:

1.  Website URL
2.  PDF upload
3.  Video URL
4.  Pasted text
5.  Topic or learning objective

### Source input screen

Use a clear page title: **What do you want to learn from?**

Show source options as selectable tabs or cards. Each option must have a
distinct icon, title, and short explanation.

**Website** - URL input - Validate URL format - Show supported-site
guidance - Button: Analyze website

**PDF** - Drag-and-drop upload zone - Browse files action - Accepted
formats and file-size limit from backend configuration - Upload progress
and retry state

**Video** - Video URL input - Explain supported platforms and transcript
requirements - Do not imply that every video can be processed

**Pasted text** - Large text area - Character or word count - Clear and
paste actions

**Topic** - Topic input - Optional learning objective - Optional learner
level

### Processing state

After submission, show a dedicated processing view:

1.  Source received
2.  Extracting content
3.  Structuring topics
4.  Preparing learning material

Use real backend processing states. If processing is delayed, show an
honest message and allow the user to leave the page while processing
continues.

Provide: - Cancel processing, when supported - Retry on failure - Clear
error details - A notification when processing completes

Never show a fake percentage when the backend cannot calculate one.

------------------------------------------------------------------------

## 6.4 Source review and generation setup

After extraction, show a source review page before generating learning
content.

### Source overview

-   Source title
-   Source type and original link or filename
-   Processing status
-   Extracted word count or page count, when available
-   Last processed date

### Extracted content outline

Show detected chapters, headings, or topics in a collapsible tree.

Allow the learner to: - Include or exclude sections - Preview extracted
text - Rename the source - Reprocess the source if supported

### Generation configuration

Use a clear step-based panel.

**Choose output** - Flashcards - Quiz - Summary and notes - Learning
plan

**Choose difficulty** - Beginner - Intermediate - Advanced - Match
source level

**Choose amount** - Short - Balanced - Comprehensive

For flashcards, allow a target card count. For quizzes, allow question
count and question types. For learning plans, ask for target date and
available study time.

Keep advanced options collapsed by default.

Primary action: **Generate learning material**

------------------------------------------------------------------------

## 6.5 AI generation and preview

Show generation progress in a calm, transparent interface.

Possible stages: - Selecting key concepts - Identifying important
facts - Creating questions and answers - Checking for duplicates -
Preparing preview

Once complete, show a preview with editable content.

### Preview actions

-   Edit item
-   Regenerate item
-   Delete item
-   Add item manually
-   Regenerate all, with confirmation
-   Save to library

The learner must be able to inspect and correct AI output before it
becomes part of their permanent library.

Show source references where available, such as page numbers, section
names, or timestamps. Do not invent citations or timestamps.

------------------------------------------------------------------------

## 6.6 Flashcard deck detail

### Header

-   Deck title
-   Subject or tags
-   Source reference
-   Number of cards
-   Last studied
-   Edit deck action
-   Study action

### Deck overview

Show: - Total cards - New cards - Learning cards - Cards due for
review - Mastered cards

Use clear labels and progress indicators.

### Card list

Each row or card preview contains: - Front text - Back preview -
Status - Optional source reference - Edit action

Provide search, sort, and filter controls for large decks.

------------------------------------------------------------------------

## 6.7 Flashcard study mode

Study mode should be distraction-free and focused.

### Layout

-   Exit button
-   Deck name
-   Progress indicator, such as "8 of 24"
-   Large centered flashcard
-   Flip or reveal interaction
-   Keyboard shortcuts on desktop
-   Rating controls after revealing the answer

### Interaction

1.  Show the question or prompt.
2.  Learner thinks of an answer.
3.  Learner selects **Reveal answer** or flips the card.
4.  Show the answer.
5.  Learner rates recall using clear options:
    -   Again
    -   Hard
    -   Good
    -   Easy
6.  Schedule the next review based on the chosen rating and
    spaced-repetition algorithm.
7.  Move to the next card.

Do not show rating controls before the answer is revealed.

### Completion screen

Show: - Cards reviewed - Correct or confident recall summary, if
measured - Time spent - Cards to review again - Button: Review difficult
cards - Button: Back to deck

Avoid presenting a learner's self-rating as an objectively measured
score.

------------------------------------------------------------------------

## 6.8 Quiz experience

### Quiz setup

Show: - Quiz title - Number of questions - Estimated duration, if
reliably calculated - Difficulty - Question types - Start quiz action

### During quiz

-   One question at a time by default.
-   Clear question number and progress.
-   Answer choices with accessible selected states.
-   Previous and Next controls.
-   Optional question navigator.
-   Clear indication of unanswered questions.
-   Submit confirmation when questions remain unanswered.

### Question types

-   Multiple choice
-   Multiple select
-   True or false
-   Short answer, if supported

### Results screen

Show: - Score - Correct and incorrect answers - Explanations - Related
source sections - Topics that need more practice - Retake quiz - Create
flashcards from missed questions

Do not reveal answers before submission unless the learner explicitly
chooses a practice mode with immediate feedback.

------------------------------------------------------------------------

## 6.9 Learning plans

### Plan creation

Collect: - Learning goal - Source or topic - Current knowledge level -
Target date - Available study time per day - Preferred study days

### Plan detail

Display: - Goal and target date - Overall progress - Weekly timeline -
Daily tasks - Lessons and review sessions - Completed and upcoming tasks

Allow learners to: - Mark tasks complete - Reschedule tasks - Adjust
daily study time - Pause or archive a plan

The plan should adapt to missed sessions without making the learner feel
punished.

------------------------------------------------------------------------

## 6.10 Progress and insights

### Overview metrics

-   Study sessions
-   Time spent learning
-   Cards reviewed
-   Quiz performance
-   Learning-plan completion

### Useful insights

-   Topics with strong recall
-   Topics that need review
-   Frequently missed concepts
-   Study consistency
-   Review workload for the next seven days

### Visualization rules

-   Use simple charts with readable labels.
-   Include date ranges and metric definitions.
-   Provide empty states when there is not enough data.
-   Do not imply that study time alone measures learning quality.
-   Ensure charts remain readable on mobile.

------------------------------------------------------------------------

## 6.11 My Library

The library is the central place for all learning assets.

### Content types

-   Sources
-   Flashcard decks
-   Quizzes
-   Notes and summaries
-   Learning plans

### Layout

Use a searchable list or grid with: - Title - Content type - Subject or
tags - Source - Updated date - Progress or status, where relevant

### Filters

-   Content type
-   Subject
-   Recently updated
-   Favorites
-   In progress
-   Completed

### Actions

-   Open
-   Rename
-   Duplicate
-   Favorite
-   Archive
-   Delete, with confirmation

Use clear distinction between deleting a generated item and deleting its
original source. Explain the consequences before destructive actions.

------------------------------------------------------------------------

## 6.12 Settings

Organize settings into sections:

**Profile** - Name - Profile image - Email

**Learning preferences** - Preferred language - Difficulty preference -
Daily study goal - Reminder schedule

**Notifications** - Review reminders - Learning-plan reminders -
Processing-complete notifications

**Appearance** - Light mode - Dark mode - System preference

**Account** - Password and security - Connected accounts - Data export,
if supported - Account deletion

------------------------------------------------------------------------

## 7. Component design system

Build reusable components instead of styling every page independently.

### Core components

-   AppShell
-   Sidebar
-   MobileNavigation
-   Topbar
-   PageHeader
-   Breadcrumbs
-   SearchInput
-   PrimaryButton
-   SecondaryButton
-   IconButton
-   TextInput
-   TextArea
-   Select
-   Tabs
-   DropdownMenu
-   Dialog
-   ConfirmationDialog
-   Toast
-   Tooltip
-   ProgressBar
-   ProgressRing
-   StatCard
-   SourceCard
-   DeckCard
-   QuizCard
-   PlanCard
-   Flashcard
-   QuestionCard
-   EmptyState
-   ErrorState
-   SkeletonLoader
-   FileDropzone
-   ProcessingTimeline

### Component states

Every interactive component must define: - Default - Hover -
Focus-visible - Active or selected - Disabled - Loading - Error, where
applicable

Use consistent labels and accessible keyboard interaction.

------------------------------------------------------------------------

## 8. Interaction and behavior requirements

1.  Every visible button must perform a real action.
2.  Every navigation item must open a real route.
3.  Every dropdown, modal, tab, and menu must work.
4.  Forms must validate input and display helpful errors.
5.  Destructive actions must require confirmation.
6.  Loading, empty, success, and error states must be designed---not
    left as blank screens.
7.  Preserve user input when a recoverable request fails.
8.  Use optimistic updates only when rollback is implemented.
9.  Show clear feedback after save, delete, upload, or generation.
10. Prevent duplicate submissions while a request is in progress.
11. Support keyboard navigation and visible focus.
12. Use confirmation before leaving a page with unsaved edits.
13. Make long-running source processing resilient to navigation and
    refresh.
14. Ensure generated content can be edited before saving.
15. Make retry behavior explicit and safe.

------------------------------------------------------------------------

## 9. Responsive behavior

### Desktop: 1200 px and above

-   Full sidebar
-   Multi-column dashboard
-   Wide source-review layout
-   Centered study card

### Tablet: 768--1199 px

-   Collapsible sidebar
-   Two-column cards where space allows
-   Simplified dashboard metrics
-   Avoid compressed forms

### Mobile: below 768 px

-   Bottom navigation
-   Single-column layouts
-   Full-width primary actions
-   Full-screen dialogs for complex workflows
-   Touch targets around 44 × 44 px or larger
-   Flashcards optimized for portrait orientation
-   Tables become stacked cards or horizontally scrollable only when
    necessary

Do not simply shrink the desktop layout. Reorganize content according to
mobile priorities.

------------------------------------------------------------------------

## 10. Accessibility requirements

Target WCAG 2.2 AA where practical.

-   Use semantic HTML landmarks and headings.
-   Associate every input with a visible label.
-   Ensure sufficient text and control contrast.
-   Do not use color as the only status indicator.
-   Support keyboard navigation.
-   Provide visible focus states.
-   Give icon-only buttons accessible names.
-   Announce important asynchronous status changes to assistive
    technology.
-   Respect reduced-motion preferences.
-   Ensure dialogs manage focus correctly.
-   Provide meaningful alternative text for informative images.

------------------------------------------------------------------------

## 11. AI experience and trust

AI must assist the learner without hiding uncertainty.

### AI behavior

-   Show what source material was used.
-   Preserve source references where possible.
-   Let learners edit generated content.
-   Avoid duplicate or nearly duplicate flashcards.
-   Prefer one clear learning objective per flashcard.
-   Keep answers concise but sufficiently explanatory.
-   Distinguish extracted facts from AI-generated explanations.
-   Do not fabricate source citations.
-   Explain when a source could not be fully processed.
-   Allow regeneration of an individual item without losing unrelated
    edits.

### Suggested AI generation controls

  Control           Options
  ----------------- ----------------------------------------
  Difficulty        Beginner, Intermediate, Advanced
  Output size       Short, Balanced, Comprehensive
  Flashcard style   Definition, Question-answer, Scenario
  Quiz style        Knowledge, Application, Mixed
  Explanation       Brief, Detailed
  Language          Auto-detect, or user-selected language

------------------------------------------------------------------------

## 12. Suggested data model

This is a starting point for implementation, not a final database
schema.

### User

-   id
-   name
-   email
-   preferences
-   created_at

### Source

-   id
-   user_id
-   type
-   title
-   original_url
-   file_reference
-   processing_status
-   extracted_content_reference
-   created_at
-   updated_at

### GeneratedItem

-   id
-   user_id
-   source_id
-   type
-   title
-   content
-   difficulty
-   created_at
-   updated_at

### Flashcard

-   id
-   generated_item_id
-   front
-   back
-   source_reference
-   status

### FlashcardReview

-   id
-   user_id
-   flashcard_id
-   rating
-   reviewed_at
-   next_review_at

### QuizAttempt

-   id
-   user_id
-   quiz_id
-   answers
-   score
-   completed_at

### LearningPlan

-   id
-   user_id
-   title
-   goal
-   target_date
-   daily_study_minutes
-   status

### LearningTask

-   id
-   learning_plan_id
-   title
-   task_type
-   scheduled_date
-   status
-   completed_at

Use proper ownership checks, database constraints, indexes, and access
control. Store large extracted files and content in suitable object
storage rather than placing large binary data directly in relational
rows.

------------------------------------------------------------------------

## 13. Recommended implementation stack

Choose tools based on the existing project and team capabilities. Avoid
replacing working infrastructure without a clear reason.

  -----------------------------------------------------------------------
  Layer                               Recommended option
  ----------------------------------- -----------------------------------
  Frontend                            Next.js + TypeScript

  Styling                             Tailwind CSS

  UI primitives                       shadcn/ui + Radix UI

  Icons                               Lucide

  Forms                               React Hook Form + Zod

  Server state                        TanStack Query

  Backend                             Next.js server functions or Node.js
                                      API

  Database                            PostgreSQL

  ORM                                 Prisma or Drizzle

  Authentication                      Auth.js or a managed auth provider

  Background jobs                     Redis + BullMQ

  File storage                        S3-compatible object storage

  AI                                  Provider-agnostic LLM integration

  PDF extraction                      A reliable PDF text extraction
                                      service/library

  Video                               Supported transcript/caption
                                      extraction pipeline

  Website extraction                  Readability-based extraction with
                                      site-specific handling

  Charts                              Recharts
  -----------------------------------------------------------------------

### Architecture principles

-   Keep source ingestion separate from AI generation.
-   Run long-running processing in background jobs.
-   Track processing status in persistent storage.
-   Use provider adapters so the AI provider can be changed.
-   Validate all AI output against schemas before saving.
-   Enforce user ownership on every resource.
-   Keep API keys and secrets on the server.
-   Add rate limits and usage limits.
-   Log failures without exposing private source content unnecessarily.

------------------------------------------------------------------------

## 14. MVP scope

Do not build every feature at once.

### MVP --- Must have

-   Sign up and sign in
-   Dashboard
-   PDF upload
-   Website URL input
-   Source processing status
-   Source review
-   AI flashcard generation
-   Editable flashcard preview
-   Flashcard library
-   Flashcard study mode
-   Basic review scheduling
-   Basic progress overview
-   Responsive layout

### Version 1.1

-   Quiz generation and attempts
-   Text input source
-   Search and filters
-   Source references on generated items
-   Learning reminders
-   Dark mode

### Version 1.2

-   Video transcript ingestion
-   Learning plans
-   Advanced progress insights
-   Multiple languages
-   Export and sharing

### Later

-   Collaborative study groups
-   Shared decks
-   Teacher or classroom workspace
-   Browser extension
-   Mobile application
-   Advanced adaptive learning recommendations

------------------------------------------------------------------------

## 15. MVP acceptance criteria

The first release is ready for user testing when:

-   A user can create an account and sign in.
-   A user can upload a supported PDF and submit a supported website
    URL.
-   The system shows accurate processing states and actionable failures.
-   A user can inspect extracted content.
-   A user can generate flashcards from selected source content.
-   Generated cards can be edited, deleted, and saved.
-   A saved deck can be reopened after refresh or a new session.
-   A user can reveal answers and rate recall during study.
-   Review scheduling persists correctly.
-   Dashboard and library reflect actual saved data.
-   Empty, loading, success, and error states are implemented.
-   Core workflows work on desktop and mobile.
-   Users cannot access another user's private sources or learning
    content.

------------------------------------------------------------------------

## 16. Design quality checklist

Before considering the UI complete, review every screen against this
checklist:

### Visual quality

-   [ ] Clear hierarchy and consistent typography
-   [ ] Consistent spacing and alignment
-   [ ] Consistent buttons, inputs, cards, and dialogs
-   [ ] Restrained use of color and shadows
-   [ ] No unnecessary gradients or decorative clutter
-   [ ] Consistent icon sizing and stroke style

### UX quality

-   [ ] Every page has a clear primary action
-   [ ] Navigation is predictable
-   [ ] Forms explain validation errors
-   [ ] Empty states guide the next action
-   [ ] Loading and processing states are clear
-   [ ] Destructive actions are confirmed
-   [ ] Unsaved changes are protected
-   [ ] Generated content is editable

### Responsive and accessibility quality

-   [ ] Desktop, tablet, and mobile layouts reviewed
-   [ ] Keyboard navigation works
-   [ ] Focus indicators are visible
-   [ ] Text contrast is sufficient
-   [ ] Touch targets are large enough
-   [ ] Dialogs and menus are accessible

### Functional quality

-   [ ] No dead buttons or placeholder links
-   [ ] No fake metrics or fake progress
-   [ ] Data persists after refresh
-   [ ] Error recovery works
-   [ ] Authorization is enforced
-   [ ] AI output is validated before saving

------------------------------------------------------------------------

## 17. Final product direction

SmartLearn AI should not look or behave like a generic AI chat
interface. Its primary experience is a structured learning workspace.

The most important workflow is:

**Add a source → Understand the content → Generate study material →
Review and edit → Study → Track retention → Review again.**

Build this workflow exceptionally well before expanding into advanced AI
features. A reliable, polished flashcard experience with excellent
source handling is a stronger first release than a broad application
with many incomplete features.
