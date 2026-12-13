/* ============================================================
   КодоГрад — статическое PWA-приложение без сборки и сервера.
   Логика: состояние в localStorage, геймификация (XP, уровни,
   ачивки), уроки, квизы, упражнения, тёмная тема, PWA-установка.
   ============================================================ */
(function () {
  'use strict'

  /* ---------- Данные ---------- */

  var DATA = window.KODOGRAD_DATA || { courses: [], achievements: [] }
  var COURSES = DATA.courses
  var ACHIEVEMENTS = DATA.achievements
  var ALL_LESSONS = []
  COURSES.forEach(function (c) {
    c.lessons.forEach(function (l) { ALL_LESSONS.push(l) })
  })

  function getCourse(id) {
    for (var i = 0; i < COURSES.length; i++) if (COURSES[i].id === id) return COURSES[i]
    return undefined
  }
  function findLesson(id) {
    for (var i = 0; i < ALL_LESSONS.length; i++) if (ALL_LESSONS[i].id === id) return ALL_LESSONS[i]
    return undefined
  }
  function getAchievement(id) {
    for (var i = 0; i < ACHIEVEMENTS.length; i++) if (ACHIEVEMENTS[i].id === id) return ACHIEVEMENTS[i]
    return undefined
  }

  /* ---------- Уровни ---------- */

  var LEVELS = [
    { title: 'Новичок', min: 0 },
    { title: 'Исследователь', min: 150 },
    { title: 'Юный кодер', min: 350 },
    { title: 'Инженер', min: 650 },
    { title: 'Разработчик', min: 1050 },
    { title: 'Мастер кода', min: 1550 },
    { title: 'Гуру', min: 2150 },
    { title: 'Повелитель трёх миров', min: 2850 },
    { title: 'Архитектор миров', min: 3700 },
    { title: 'Легенда КодоГрада', min: 4800 }
  ]

  function getLevelInfo(xp) {
    var idx = 0
    for (var i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i].min) idx = i
    var cur = LEVELS[idx]
    var next = LEVELS[idx + 1] || null
    var progressPct = next
      ? Math.min(100, Math.round(((xp - cur.min) / (next.min - cur.min)) * 100))
      : 100
    return {
      level: idx + 1,
      title: cur.title,
      nextXp: next ? next.min : null,
      progressPct: progressPct,
      toNext: next ? Math.max(0, next.min - xp) : 0
    }
  }

  /* ---------- Иконки (эмодзи вместо библиотеки) ---------- */

  var ICONS = {
    rocket: '🚀', package: '📦', brain: '🧠', wand: '🪄', hammer: '🔨',
    layout: '🧱', zap: '⚡', calculator: '🧮', github: '🐙', footprints: '👣',
    star: '⭐', trophy: '🏆', flame: '🔥', crown: '👑', gamepad: '🎮',
    boxes: '🗃️', globe: '🌍', palette: '🎨', braces: '🔣', headset: '🎧',
    home: '🏠', compass: '🧭', eye: '👁️', shapes: '🔷', clapper: '🎬',
    cog: '⚙️', gem: '💎', flag: '🚩', browser: '🪟', lightbulb: '💡',
    puzzle: '🧩', smartphone: '📱', book: '📖', map: '🗺️', monitor: '📺'
  }
  function icon(key) { return ICONS[key] || '🚀' }

  /* ---------- Утилиты ---------- */

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  }

  function todayStr() { return new Date().toISOString().slice(0, 10) }
  function yesterdayStr() {
    var d = new Date()
    d.setDate(d.getDate() - 1)
    return d.toISOString().slice(0, 10)
  }

  function pluralDays(n) {
    var m10 = n % 10, m100 = n % 100
    if (m10 === 1 && m100 !== 11) return 'день'
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'дня'
    return 'дней'
  }

  function pluralN(n, one, few, many) {
    var m10 = n % 10, m100 = n % 100
    if (m10 === 1 && m100 !== 11) return one
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
    return many
  }

  /* ---------- Состояние (localStorage) ---------- */

  var STORAGE_KEY = 'kodograd-progress-v1'
  var THEME_KEY = 'kodograd-theme'

  var DEFAULT_STATE = {
    userName: 'друг',
    xp: 0,
    completed: [],
    scores: {},
    exerciseDone: [],
    badges: [],
    streak: 0,
    lastDay: '',
    started: false,
    activeCourse: 'android'
  }

  var S = loadState()

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        var parsed = JSON.parse(raw)
        var st = {}
        for (var k in DEFAULT_STATE) st[k] = parsed[k] !== undefined ? parsed[k] : DEFAULT_STATE[k]
        return st
      }
    } catch (e) { /* пусто */ }
    return JSON.parse(JSON.stringify(DEFAULT_STATE))
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S)) } catch (e) { /* пусто */ }
  }

  /* Runtime-состояние (не сохраняется) */
  var R = {
    view: S.started ? 'academy' : 'hero',
    lessonId: null,
    trackId: null,
    quiz: null,     /* { step, answers, finished } */
    exercise: null, /* { selected, checked } */
    result: null    /* результат последнего прохождения */
  }

  /* ---------- Геймификация ---------- */

  function checkNewBadges(completed, scores, streak, have) {
    var earned = []
    if (completed.length >= 1) earned.push('first_step')
    if (completed.length >= 10) earned.push('ten_lessons')

    COURSES.forEach(function (course) {
      course.tracks.forEach(function (track) {
        track.modules.forEach(function (m) {
          var allDone = m.lessons.every(function (l) { return completed.indexOf(l.id) !== -1 })
          if (allDone) earned.push('module_' + m.id)
        })
      })
      if (course.lessons.length > 0) {
        var courseDone = course.lessons.every(function (l) { return completed.indexOf(l.id) !== -1 })
        if (courseDone) earned.push('course_' + course.id)
      }
    })

    var touchedAll = COURSES.length > 0 && COURSES.every(function (c) {
      return c.lessons.some(function (l) { return completed.indexOf(l.id) !== -1 })
    })
    if (touchedAll) earned.push('explorer_3')

    var perfects = 0
    for (var k in scores) if (scores[k] === 100) perfects++
    if (perfects >= 1) earned.push('perfect_quiz')
    if (perfects >= 5) earned.push('five_perfect')
    if (streak >= 3) earned.push('streak_3')
    if (ALL_LESSONS.length > 0 && completed.length >= ALL_LESSONS.length) earned.push('marathon')

    return earned.filter(function (b) { return have.indexOf(b) === -1 })
  }

  function completeLesson(lessonId, correct, total) {
    var lesson = findLesson(lessonId)
    if (!lesson || total <= 0) return null
    var score = Math.round((correct / total) * 100)
    var firstTime = S.completed.indexOf(lessonId) === -1
    var prevScore = S.scores[lessonId] || 0

    var xpLesson = firstTime ? lesson.xp : 0
    var xpQuiz = firstTime ? correct * 10 : 0
    var xpPerfect = (score === 100 && prevScore < 100) ? 20 : 0

    S.scores[lessonId] = Math.max(prevScore, score)

    if (S.lastDay !== todayStr()) {
      S.streak = S.lastDay === yesterdayStr() ? S.streak + 1 : 1
      S.lastDay = todayStr()
    }

    if (firstTime) S.completed.push(lessonId)
    var newBadges = checkNewBadges(S.completed, S.scores, S.streak, S.badges)
    var xpBadges = 0
    newBadges.forEach(function (id) {
      var a = getAchievement(id)
      if (a) xpBadges += a.xpBonus
      S.badges.push(id)
    })
    var xpGained = xpLesson + xpQuiz + xpPerfect + xpBadges
    S.xp += xpGained
    saveState()

    return {
      xpGained: xpGained, xpLesson: xpLesson, xpQuiz: xpQuiz,
      xpPerfect: xpPerfect, xpBadges: xpBadges,
      newBadges: newBadges, firstTime: firstTime, score: score
    }
  }

  function solveExercise(lessonId) {
    if (S.exerciseDone.indexOf(lessonId) !== -1) return 0
    S.exerciseDone.push(lessonId)
    S.xp += 15
    saveState()
    return 15
  }

  function markPwaInstalled() {
    if (S.badges.indexOf('pwa_home') !== -1) return 0
    var a = getAchievement('pwa_home')
    var bonus = a ? a.xpBonus : 100
    S.badges.push('pwa_home')
    S.xp += bonus
    saveState()
    return bonus
  }

  function resetProgress() {
    S = JSON.parse(JSON.stringify(DEFAULT_STATE))
    saveState()
    R.view = 'hero'
    R.lessonId = null
    R.trackId = null
    R.quiz = null
    R.exercise = null
    R.result = null
  }

  /* ---------- Разблокировка уроков ---------- */

  function isUnlocked(lessonId) {
    var lesson = findLesson(lessonId)
    if (!lesson) return false
    var course = getCourse(lesson.courseId)
    if (!course) return false
    var track = course.lessons.filter(function (l) { return l.trackId === lesson.trackId })
    var idx = track.findIndex(function (l) { return l.id === lessonId })
    if (idx <= 0) return true
    return S.completed.indexOf(track[idx - 1].id) !== -1
  }

  function getNextLesson(lessonId) {
    var lesson = findLesson(lessonId)
    if (!lesson) return null
    var course = getCourse(lesson.courseId)
    if (!course) return null
    var track = course.lessons.filter(function (l) { return l.trackId === lesson.trackId })
    var idx = track.findIndex(function (l) { return l.id === lessonId })
    if (idx < 0) return null
    return track[idx + 1] || null
  }

  function findCourseTarget(course) {
    for (var i = 0; i < course.lessons.length; i++) {
      if (S.completed.indexOf(course.lessons[i].id) === -1) return course.lessons[i]
    }
    return course.lessons[course.lessons.length - 1]
  }

  /* ---------- Тосты ---------- */

  var toastBox

  function toast(message, desc, ok) {
    if (!toastBox) toastBox = document.getElementById('toasts')
    if (!toastBox) return
    var el = document.createElement('div')
    el.className = 'toast' + (ok ? ' ok' : '')
    el.innerHTML = '<div>' + esc(message) + '</div>' + (desc ? '<small>' + esc(desc) + '</small>' : '')
    toastBox.appendChild(el)
    setTimeout(function () {
      el.classList.add('hide')
      setTimeout(function () { el.remove() }, 350)
    }, 3200)
  }

  /* ---------- Конфетти ---------- */

  var CONFETTI_COLORS = ['#22c55e', '#84cc16', '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#14b8a6']

  function burstConfetti(count) {
    count = count || 90
    for (var i = 0; i < count; i++) {
      var p = document.createElement('div')
      p.className = 'confetti-piece'
      var size = 6 + Math.random() * 9
      var round = Math.random() > 0.5
      p.style.left = (Math.random() * 100) + 'vw'
      p.style.width = size + 'px'
      p.style.height = (round ? size : size * 0.45) + 'px'
      p.style.borderRadius = round ? '50%' : '2px'
      p.style.background = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]
      p.style.setProperty('--dur', (1.7 + Math.random() * 1.7) + 's')
      p.style.animationDelay = (Math.random() * 0.45) + 's'
      document.body.appendChild(p)
      setTimeout(function (el) { return function () { el.remove() } }(p), 4200)
    }
  }

  /* ---------- Рендер: шапка ---------- */

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
  }

  function isIos() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent)
  }

  var deferredPrompt = null

  function renderHeader() {
    var el = document.getElementById('site-header')
    if (!el) return
    var level = getLevelInfo(S.xp)
    var themeIcon = document.documentElement.getAttribute('data-theme') === 'dark' ? '☀️' : '🌙'

    var installBtn = ''
    if (!isStandalone()) {
      if (deferredPrompt || isIos()) {
        installBtn =
          '<button class="install-btn" data-action="install" aria-label="Установить приложение на устройство">' +
          '⬇️ <span>Установить</span></button>'
      }
    }

    var streak = S.streak > 0
      ? '<span class="streak-chip" title="Дней занимался подряд">🔥 ' + S.streak + '</span>'
      : ''

    el.innerHTML =
      '<div class="header-inner">' +
        '<button class="brand" data-action="home" aria-label="На главную">' +
          '<span class="brand-logo"><img src="icons/icon-192.png" alt=""></span>' +
          '<span class="brand-text"><b>КодоГрад</b><small>три академии разработки</small></span>' +
        '</button>' +
        '<nav class="nav" aria-label="Навигация">' +
          (S.started
            ? '<button class="nav-btn' + (R.view === 'academy' ? ' active' : '') + '" data-action="nav" data-view="academy" aria-label="Выбор академии">🏛️ <span>Академии</span></button>'
            : '') +
          '<button class="nav-btn' + (R.view === 'map' ? ' active' : '') + '" data-action="nav" data-view="map" aria-label="Карта приключений">🗺️ <span>Карта</span></button>' +
          '<button class="nav-btn' + (R.view === 'achievements' ? ' active' : '') + '" data-action="nav" data-view="achievements" aria-label="Награды и достижения">🏆 <span>Награды</span></button>' +
        '</nav>' +
        '<div class="header-right">' +
          streak +
          '<div class="level-box" aria-label="Опыт и уровень">' +
            '<div class="row"><span class="level-title">Ур. ' + level.level + ' · ' + esc(level.title) + '</span>' +
            '<span class="level-xp">' + S.xp + ' XP</span></div>' +
            '<div class="progress"><i style="width:' + level.progressPct + '%"></i></div>' +
          '</div>' +
          '<span class="level-chip" aria-label="Уровень ' + level.level + '">⚡ Ур. ' + level.level + '</span>' +
          installBtn +
          '<button class="icon-btn" data-action="theme" aria-label="Переключить светлую и тёмную тему">' + themeIcon + '</button>' +
        '</div>' +
      '</div>'
  }

  /* ---------- Рендер: футер ---------- */

  function renderFooter() {
    var el = document.getElementById('site-footer')
    if (!el) return
    var year = new Date().getFullYear()
    el.innerHTML =
      '<div class="footer-inner">' +
        '<div class="footer-brand">' +
          '<img class="footer-emblem" src="icons/icon-192.png" alt="Эмблема КодоГрада — городок">' +
          '<p><b>КодоГрад</b> — академия юных разработчиков' +
            '<span class="footer-meta"> · © ' + year + ' · учебный проект</span></p>' +
        '</div>' +
        '<p class="footer-copy">© ' + year + ' · учебный проект</p>' +
        '<p class="footer-privacy">Прогресс хранится только на этом устройстве</p>' +
        '<a class="footer-dev" href="https://ds-analytics.ru/" target="_blank" rel="noopener noreferrer">' +
          'Разработка — <b>DSA</b> <span class="footer-dim">· Data Source Analytics</span>' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>' +
        '</a>' +
      '</div>'
  }

  /* ---------- Рендер: hero ---------- */

  function renderHero() {
    var doneCount = S.completed.length
    var pct = ALL_LESSONS.length ? Math.round((doneCount / ALL_LESSONS.length) * 100) : 0
    var moduleCount = COURSES.reduce(function (s, c) {
      return s + c.tracks.reduce(function (n, t) { return n + t.modules.length }, 0)
    }, 0)

    var progressHtml = (S.started && doneCount > 0)
      ? '<div class="hero-progress"><div class="row"><span>Пройдено ' + doneCount + ' из ' + ALL_LESSONS.length +
        '</span><b>' + pct + '%</b></div><div class="progress"><i style="width:' + pct + '%"></i></div></div>'
      : ''

    var coursesQuick = COURSES.map(function (c) {
      var done = c.lessons.filter(function (l) { return S.completed.indexOf(l.id) !== -1 }).length
      var tracksLine = c.tracks.length > 1
        ? c.tracks.map(function (t) { return t.title }).join(' · ')
        : c.tagline
      return (
        '<button class="course-quick c-' + c.color + '" data-action="open-course" data-course="' + c.id + '">' +
          '<img src="' + c.mentor.hero + '" alt="">' +
          '<span><span class="t">' + esc(c.title) + ' · ' + esc(c.subtitle) + '</span>' +
          '<span class="s">' + esc(tracksLine) + '</span>' +
          '<span class="s">' + done + '/' + c.lessons.length + ' занятий</span></span>' +
        '</button>'
      )
    }).join('')

    return (
      '<div class="view view-anim">' +
        '<section class="hero">' +
          '<div class="hero-section">' +
            '<span class="hero-eyebrow">✨ Три академии для юных разработчиков 9–14 лет</span>' +
            '<h1>Стань настоящим <em>разработчиком</em></h1>' +
            '<p class="hero-lead">КодоГрад — город трёх академий. Робот Дроидик научит делать приложения для Android, дракончик Пиксель — игры на Unity, Unreal и VR, а лисёнок Фокси — настоящие сайты. По шагам, играя и зарабатывая XP.</p>' +
            '<div class="hero-cta">' +
              '<button class="btn btn-lg" data-action="start">🚀 ' + (S.started ? 'Продолжить путь' : 'Начать приключение') + '</button>' +
              '<button class="btn btn-lg btn-outline" data-action="nav" data-view="academy">🏛️ Смотреть академии</button>' +
            '</div>' +
            progressHtml +
          '</div>' +
          '<div class="hero-mascots" aria-hidden="true">' +
            '<img class="float float-2" src="images/mascot-gamedev.png" alt="">' +
            '<img class="float" src="images/mascot-hero.png" alt="">' +
            '<img class="float float-3" src="images/mascot-webdev.png" alt="">' +
            '<img class="city-bg" src="icons/icon-512.png" alt="">' +
            '<img class="mini-emblem" src="icons/icon-192.png" alt="">' +
          '</div>' +
        '</section>' +

        '<section class="hero-stats">' +
          '<div class="card stat-card"><b>' + COURSES.length + '</b><span>академии-города</span></div>' +
          '<div class="card stat-card"><b>' + moduleCount + '</b><span>модулей-островов</span></div>' +
          '<div class="card stat-card"><b>' + ALL_LESSONS.length + '</b><span>' + pluralN(ALL_LESSONS.length, 'занятие с квизами', 'занятия с квизами', 'занятий с квизами') + '</span></div>' +
        '</section>' +

        '<section>' +
          '<h2 class="section-title" style="text-align:center">Что внутри приключения?</h2>' +
          '<div class="features">' +
            featureCard('🗺️', 'Карты-пути', 'Уроки открываются по порядку, как уровни в игре — в каждой академии своя карта') +
            featureCard('⌨️', 'Настоящий код', 'Kotlin, C# и Blueprint, HTML, CSS и JavaScript — с примерами и задачами «вставь слово»') +
            featureCard('🏆', 'XP и ачивки', 'Уровни, серия дней и ' + ACHIEVEMENTS.length + ' наград — общий счёт сразу для трёх академий') +
            featureCard('📴', 'Работает офлайн', 'Установи приложение на телефон — занятия, квизы и прогресс доступны даже без интернета') +
          '</div>' +
        '</section>' +

        '<section class="card hero-courses">' +
          '<h2 class="section-title">Три пути — выбери свой</h2>' +
          '<p class="section-sub">Все пути начинаются с нуля. Начни с любого — прогресс и XP общие.</p>' +
          '<div class="hero-courses-grid">' + coursesQuick + '</div>' +
        '</section>' +

        '<section class="final-cta">' +
          '<div>' +
            '<h2>Готов? Полетели!</h2>' +
            '<p>Через эти занятия у тебя будет настоящее приложение для Android, собственная игра и сайт, опубликованный в интернете. Как у настоящего разработчика.</p>' +
          '</div>' +
          '<button class="btn btn-lg" style="background:var(--card);color:var(--foreground)" data-action="start">▶ ' + (S.started ? 'Продолжить' : 'Начать сейчас') + '</button>' +
        '</section>' +
      '</div>'
    )
  }

  function featureCard(ico, title, text) {
    return (
      '<div class="card feature"><span class="ico">' + ico + '</span><b>' + esc(title) + '</b><p>' + esc(text) + '</p></div>'
    )
  }

  /* ---------- Рендер: выбор академии ---------- */

  function renderAcademy() {
    var level = getLevelInfo(S.xp)
    var globalTarget = null
    for (var i = 0; i < ALL_LESSONS.length; i++) {
      if (S.completed.indexOf(ALL_LESSONS[i].id) === -1) { globalTarget = ALL_LESSONS[i]; break }
    }

    var courseNames = { android: 'Дроидика', gamedev: 'Пикселя', webdev: 'Фокси' }

    var greetingText = globalTarget
      ? 'Пройдено ' + S.completed.length + ' из ' + ALL_LESSONS.length + ' занятий. Следующая цель: «' +
        esc(globalTarget.title) + '» в академии ' + (courseNames[globalTarget.courseId] || '') + '.'
      : 'Ты прошёл все занятия всех академий. Можно перепроходить квизы и улучшать рекорды!'

    var streakHtml = S.streak > 0
      ? '<div style="margin-top:0.9rem"><span class="chip chip-amber">🔥 Серия: ' + S.streak + ' дн. подряд</span></div>'
      : ''

    var cards = COURSES.map(function (c) {
      var done = c.lessons.filter(function (l) { return S.completed.indexOf(l.id) !== -1 }).length
      var pct = c.lessons.length ? Math.round((done / c.lessons.length) * 100) : 0
      var startedHere = done > 0
      var finished = done === c.lessons.length && c.lessons.length > 0

      var trackChips = c.tracks.map(function (t) {
        return '<span class="chip mod-chip c-' + t.color + '">' + icon(t.icon) + ' ' + esc(t.title) + '</span>'
      }).join('')

      var btnText = finished ? '✅ Пройдено — повторить' : startedHere ? '▶ Продолжить' : '▶ Начать путь'

      return (
        '<article class="academy-card c-' + c.color + '">' +
          '<header class="academy-head">' +
            '<img class="float" src="' + c.mentor.hero + '" alt="Наставник ' + esc(c.mentor.name) + '">' +
            '<div><p class="sub" style="margin:0">' + esc(c.subtitle) + '</p>' +
            '<h3>' + esc(c.title) + '</h3>' +
            '<p class="who">наставник: ' + esc(c.mentor.name) + ', ' + esc(c.mentor.role) + '</p></div>' +
          '</header>' +
          '<div class="academy-body">' +
            '<p class="desc">' + esc(c.tagline) + '. ' + esc(c.description) + '</p>' +
            '<div class="track-chips">' + trackChips + '</div>' +
            '<div class="academy-progress">' +
              '<div class="row"><span>' + done + ' / ' + c.lessons.length + ' занятий</span><b>' + pct + '%</b></div>' +
              '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
            '</div>' +
            '<button class="btn" data-action="open-course" data-course="' + c.id + '">' + btnText + '</button>' +
          '</div>' +
        '</article>'
      )
    }).join('')

    return (
      '<div class="view view-anim">' +
        '<section class="card greeting">' +
          '<div class="flex-1">' +
            '<p class="eyebrow" style="margin:0">' + esc(level.title) + ' · ' + S.xp + ' XP</p>' +
            '<h1>Салют, ' + esc(S.userName) + '!</h1>' +
            '<p>' + greetingText + '</p>' +
          '</div>' +
          (globalTarget
            ? '<button class="btn" data-action="open-lesson" data-lesson="' + globalTarget.id + '">▶ Продолжить обучение →</button>'
            : '') +
          streakHtml +
        '</section>' +

        '<section>' +
          '<h2 class="section-title">Выбери академию</h2>' +
          '<p class="section-sub">Три наставника — три пути. Начни с любого, прогресс общий.</p>' +
          '<div class="academies">' + cards + '</div>' +
        '</section>' +

        '<section class="card hint-card">' +
          '<span class="ico" aria-hidden="true">⏱️</span>' +
          '<p>Занятия открываются по порядку внутри каждого пути — как уровни в игре. В академии Пикселя три независимых пути: Unity, Unreal и VR — можно выбрать любой. XP, ачивки и уровень считаются сразу для всех академий.</p>' +
        '</section>' +
      '</div>'
    )
  }

  /* ---------- Рендер: карта курса ---------- */

  function renderMap() {
    var course = getCourse(S.activeCourse) || COURSES[0]
    if (!course) return '<div class="view"></div>'
    var level = getLevelInfo(S.xp)

    /* Активный трек: сохранённый или первый с незавершёнными занятиями */
    var activeTrack = course.tracks.find(function (t) { return t.id === R.trackId })
    if (!activeTrack) {
      activeTrack = course.tracks.find(function (t) {
        return t.modules.some(function (m) {
          return m.lessons.some(function (l) { return S.completed.indexOf(l.id) === -1 })
        })
      }) || course.tracks[0]
    }
    R.trackId = activeTrack ? activeTrack.id : null

    var target = findCourseTarget(course)
    var doneCount = course.lessons.filter(function (l) { return S.completed.indexOf(l.id) !== -1 }).length
    var allDone = doneCount >= course.lessons.length
    var coursePct = course.lessons.length ? Math.round((doneCount / course.lessons.length) * 100) : 0

    var tracksHtml = ''
    if (course.tracks.length > 1) {
      tracksHtml =
        '<section aria-label="Выбор направления">' +
          '<h2 class="section-title">Выбери направление</h2>' +
          '<p class="section-sub">Три независимых пути — начни с того, что интереснее. Прошёл один? Открывай следующий!</p>' +
          '<div class="tracks">' +
            course.tracks.map(function (t) {
              var tLessons = course.lessons.filter(function (l) { return l.trackId === t.id })
              var tDone = tLessons.filter(function (l) { return S.completed.indexOf(l.id) !== -1 }).length
              var tFinished = tDone === tLessons.length && tLessons.length > 0
              var active = t.id === activeTrack.id
              return (
                '<button class="track-tab c-' + t.color + (active ? ' active' : '') + '" data-action="open-track" data-track="' + t.id + '" aria-pressed="' + active + '">' +
                  '<span class="bubble">' + icon(t.icon) + '</span>' +
                  '<span style="min-width:0"><span class="t">' + esc(t.title) + (tFinished ? ' ✅' : '') + '</span><br><span class="s">' + esc(t.tagline) + '</span></span>' +
                  '<span class="count">' + tDone + '/' + tLessons.length + '</span>' +
                '</button>'
              )
            }).join('') +
          '</div>' +
        '</section>'
    }

    var modulesHtml = (activeTrack ? activeTrack.modules : []).map(function (m) {
      var mDone = m.lessons.filter(function (l) { return S.completed.indexOf(l.id) !== -1 }).length
      var mTotal = m.lessons.length
      var mPct = mTotal ? Math.round((mDone / mTotal) * 100) : 0
      var moduleLocked = !isUnlocked(m.lessons[0].id)
      var moduleDone = mDone === mTotal

      var lessonsHtml = m.lessons.map(function (l, li) {
        var done = S.completed.indexOf(l.id) !== -1
        var unlocked = isUnlocked(l.id)
        var isCurrent = !done && unlocked && target && l.id === target.id
        var best = S.scores[l.id]

        var ico = done ? '<span class="lesson-ico done">✅</span>'
          : unlocked ? '<span class="lesson-ico play">▶</span>'
          : '<span class="lesson-ico lock">🔒</span>'

        return (
          '<li><button class="lesson-btn' + (unlocked ? '' : ' locked') + (isCurrent ? ' current' : '') + '"' +
            (unlocked ? '' : ' disabled') +
            ' data-action="open-lesson" data-lesson="' + l.id + '">' +
            ico +
            '<span class="body"><span class="t">' + (li + 1) + '. ' + esc(l.title) + '</span>' +
            '<span class="m"><span>⏱ ' + l.durationMin + ' мин</span><span>⚡ +' + l.xp + ' XP</span></span></span>' +
            (done && best !== undefined ? '<span class="score">' + best + '%</span>' : '') +
          '</button></li>'
        )
      }).join('')

      return (
        '<article class="module-card c-' + m.color + (moduleLocked ? ' locked' : '') + '">' +
          '<header class="module-head">' +
            '<span class="bubble">' + icon(m.icon) + '</span>' +
            '<div>' +
              '<div class="chips">' +
                '<span class="chip mod-chip">Модуль ' + (activeTrack.modules.indexOf(m) + 1) + '</span>' +
                (moduleDone ? '<span class="chip chip-ok">✅ Пройден</span>' : '') +
                (moduleLocked ? '<span class="chip">🔒 Закрыт</span>' : '') +
              '</div>' +
              '<h2>' + esc(m.title) + '</h2>' +
              '<p class="tagline">' + esc(m.tagline) + '</p>' +
            '</div>' +
          '</header>' +
          '<div class="module-progress"><div class="progress"><i style="width:' + mPct + '%"></i></div><b>' + mDone + '/' + mTotal + '</b></div>' +
          '<ul class="lesson-list">' + lessonsHtml + '</ul>' +
        '</article>'
      )
    }).join('')

    var streakHtml = S.streak > 0
      ? '<div style="margin-top:1rem"><span class="chip chip-amber">🔥 Серия: ' + S.streak + ' ' + pluralDays(S.streak) + ' подряд</span></div>'
      : ''

    return (
      '<div class="view view-anim">' +
        '<section class="card map-head">' +
          '<button class="top-btn" data-action="nav" data-view="academy">🏛️ Все академии</button>' +
          '<div class="map-head-row">' +
            '<img class="float" src="' + course.mentor.hero + '" alt="Наставник ' + esc(course.mentor.name) + '">' +
            '<div class="info">' +
              '<p class="eyebrow" style="margin:0">' + esc(course.subtitle) + ' · ' + esc(level.title) + '</p>' +
              '<h1>Академия «' + esc(course.title) + '»</h1>' +
              '<p class="desc">' + (allDone
                ? 'Вся академия пройдена, ' + esc(S.userName) + '! Можно перепроходить квизы и улучшать рекорды.'
                : 'Пройдено ' + doneCount + ' из ' + course.lessons.length + ' занятий. Следующая цель: «' + esc(target.title) + '».') +
              '</p>' +
            '</div>' +
            '<div class="map-side">' +
              '<div><div class="row"><span>Прогресс академии</span><b>' + coursePct + '%</b></div>' +
              '<div class="progress"><i style="width:' + coursePct + '%"></i></div></div>' +
              (!allDone && target
                ? '<button class="btn" data-action="open-lesson" data-lesson="' + target.id + '">Продолжить путь →</button>'
                : '') +
            '</div>' +
          '</div>' +
          streakHtml +
        '</section>' +
        tracksHtml +
        '<div class="modules">' + modulesHtml + '</div>' +
      '</div>'
    )
  }

  /* ---------- Рендер: учебные блоки ---------- */

  var codeCopies = {}

  function renderBlock(b) {
    switch (b.type) {
      case 'text':
        return '<p class="block-text">' + esc(b.text) + '</p>'
      case 'heading':
        return '<h3 class="block-heading">' + esc(b.text) + '</h3>'
      case 'analogy':
        return (
          '<div class="block-analogy"><p class="cap">🧩 Аналогия · ' + esc(b.title) + '</p>' +
          '<p>' + esc(b.text) + '</p></div>'
        )
      case 'code':
        return renderCodeBlock(b.language, b.code, b.output, b.caption)
      case 'tip':
        return (
          '<div class="block-tip"><span class="ico" aria-hidden="true">💡</span>' +
          '<p><b>Совет Дроидика.</b> ' + esc(b.text) + '</p></div>'
        )
      case 'warning':
        return (
          '<div class="block-warning"><span class="ico" aria-hidden="true">⚠️</span>' +
          '<p><b>Осторожно!</b> ' + esc(b.text) + '</p></div>'
        )
      case 'task':
        return (
          '<div class="block-task"><p class="cap">✏️ ' + esc(b.title) + '</p>' +
          '<p>' + esc(b.text) + '</p></div>'
        )
      case 'list':
        return (
          '<div>' +
          (b.title ? '<p class="block-list-title">' + esc(b.title) + '</p>' : '') +
          '<ul class="block-list">' + b.items.map(function (i) { return '<li>' + esc(i) + '</li>' }).join('') + '</ul>' +
          '</div>'
        )
      default:
        return ''
    }
  }

  function renderCodeBlock(language, code, output, caption) {
    var uid = 'c' + Date.now() + Math.random().toString(36).slice(2, 7)
    codeCopies[uid] = code
    var html =
      '<figure class="codeblock">' +
        '<header>' +
          '<span class="dot r"></span><span class="dot a"></span><span class="dot g"></span>' +
          '<span class="lang">' + esc(window.KG.langLabel(language)) + '</span>' +
          '<button class="copy" data-action="copy-code" data-copy="' + uid + '" aria-label="Скопировать код">Копировать</button>' +
        '</header>' +
        '<pre><code>' + window.KG.highlight(code, language) + '</code></pre>' +
        (output
          ? '<div class="output"><p class="cap">💻 Вывод</p><pre>' + esc(output) + '</pre></div>'
          : '') +
        (caption ? '<figcaption>' + esc(caption) + '</figcaption>' : '') +
      '</figure>'
    return html
  }

  /* ---------- Рендер: упражнение «вставь слово» ---------- */

  function renderExerciseBox(lesson) {
    var ex = lesson.exercise
    if (!ex) return ''
    var st = R.exercise || { selected: null, checked: false }
    R.exercise = st

    var solvedBefore = S.exerciseDone.indexOf(lesson.id) !== -1

    var parts = ex.code.split('___')
    var before = parts[0] || ''
    var after = parts.slice(1).join('___')
    var isCorrect = st.selected === ex.correctIndex

    var gapClass = 'gap'
    if (st.checked) gapClass += isCorrect ? ' ok' : ' err'

    var gapText = st.selected !== null ? esc(ex.options[st.selected]) : '???'

    var codeLine =
      window.KG.highlight(before, 'kotlin') +
      '<span class="' + gapClass + '">' + gapText + '</span>' +
      window.KG.highlight(after, 'kotlin')

    var inner
    if (!st.checked) {
      inner =
        '<p class="prompt">' + esc(ex.prompt) + '</p>' +
        '<div class="code-line">' + codeLine + '</div>' +
        '<div class="ex-options">' +
          ex.options.map(function (opt, i) {
            return '<button class="ex-opt' + (st.selected === i ? ' selected' : '') + '" data-action="ex-pick" data-idx="' + i + '">' + esc(opt) + '</button>'
          }).join('') +
        '</div>' +
        '<button class="btn" style="margin-top:0.9rem" data-action="ex-check"' + (st.selected === null ? ' disabled' : '') + '>Проверить</button>'
    } else {
      inner =
        '<p class="prompt">' + esc(ex.prompt) + '</p>' +
        '<div class="code-line">' + codeLine + '</div>' +
        '<div class="ex-result ' + (isCorrect ? 'ok' : 'err') + '">' +
          '<span>' + (isCorrect ? '✅' : '❌') + '</span>' +
          '<p style="margin:0"><b class="' + (isCorrect ? 'ok' : 'err') + '">' + (isCorrect ? 'Верно!' : 'Не совсем.') + '</b> ' + esc(ex.explanation) + '</p>' +
        '</div>' +
        (!isCorrect ? '<button class="btn btn-outline" style="margin-top:0.9rem" data-action="ex-retry">🔄 Попробовать ещё раз</button>' : '')
    }

    return (
      (solvedBefore && !st.checked
        ? '<p class="chip chip-ok" style="margin:0 0 0.8rem">✅ Ты уже решал это упражнение</p>'
        : '') +
      inner
    )
  }

  /* ---------- Рендер: квиз ---------- */

  var QUIZ_LETTERS = ['А', 'Б', 'В', 'Г', 'Д']

  function renderQuizBox(lesson) {
    var questions = lesson.quiz
    var q = R.quiz
    if (!q) return ''
    var step = q.step
    var current = questions[step]

    /* Итоговый экран квиза */
    if (q.finished) {
      var correct = 0
      questions.forEach(function (qq, i) { if (q.answers[i] === qq.correctIndex) correct++ })
      var score = Math.round((correct / questions.length) * 100)
      return (
        '<div class="quiz-finish">' +
          '<p class="big">' + correct + ' / ' + questions.length + '</p>' +
          '<p class="verdict">' + (score === 100 ? 'Идеально! Все ответы верные!'
            : score >= 60 ? 'Хороший результат!'
            : 'Есть куда расти — попробуй ещё раз!') + '</p>' +
          '<button class="btn btn-outline" data-action="quiz-retake">🔄 Пройти ещё раз</button>' +
        '</div>'
      )
    }

    var selected = q.answers[step]

    var dots = questions.map(function (qq, i) {
      var a = q.answers[i]
      var cls = 'dot-q'
      if (a === null) cls += i === step ? ' current' : ''
      else cls += a === qq.correctIndex ? ' ok' : ' err'
      return '<span class="' + cls + '"></span>'
    }).join('')

    var options = current.options.map(function (opt, i) {
      var isCorrect = i === current.correctIndex
      var isSelected = selected === i
      var cls = 'quiz-opt'
      var disabled = ''
      if (selected !== null) {
        disabled = ' disabled'
        if (isCorrect) cls += ' correct'
        else if (isSelected) cls += ' wrong'
        else cls += ' dim'
      }
      var letter = selected !== null
        ? (isCorrect ? '✓' : isSelected ? '✕' : QUIZ_LETTERS[i])
        : QUIZ_LETTERS[i]
      return (
        '<button class="' + cls + '"' + disabled + ' data-action="answer" data-idx="' + i + '">' +
          '<span class="letter">' + letter + '</span>' + esc(opt) +
        '</button>'
      )
    }).join('')

    var explain = selected !== null
      ? '<div class="quiz-explain"><span class="ico" aria-hidden="true">💡</span><p style="margin:0">' + esc(current.explanation) + '</p></div>'
      : ''

    var nextBtn = selected !== null
      ? '<div class="quiz-next"><button class="btn" data-action="quiz-next">' +
        (step + 1 < questions.length ? 'Дальше →' : 'Узнать результат 🎉') + '</button></div>'
      : ''

    return (
      '<div>' +
        '<div class="quiz-dots" aria-label="Прогресс квиза">' + dots +
        '<span class="counter">' + (step + 1) + ' / ' + questions.length + '</span></div>' +
        '<p class="quiz-question">' + esc(current.question) + '</p>' +
        '<div class="quiz-options">' + options + '</div>' +
        explain + nextBtn +
      '</div>'
    )
  }

  /* ---------- Рендер: урок ---------- */

  function renderLesson() {
    var lesson = R.lessonId ? findLesson(R.lessonId) : null
    if (!lesson) {
      return (
        '<div class="view view-anim" style="text-align:center;padding:3rem 0">' +
          '<p class="muted" style="font-weight:800">Занятие не найдено.</p>' +
          '<button class="btn btn-outline" style="margin-top:1rem" data-action="nav" data-view="map">← На карту</button>' +
        '</div>'
      )
    }

    var course = getCourse(lesson.courseId)
    var next = getNextLesson(lesson.id)
    var wasCompleted = S.completed.indexOf(lesson.id) !== -1
    var bestScore = S.scores[lesson.id]
    var trackLessons = course.lessons.filter(function (l) { return l.trackId === lesson.trackId })
    var lessonIndex = trackLessons.findIndex(function (l) { return l.id === lesson.id })
    var lessonModule = null
    course.tracks.forEach(function (t) {
      t.modules.forEach(function (m) { if (m.id === lesson.moduleId) lessonModule = m })
    })

    /* Инициализация квиза и упражнения при открытии урока */
    if (!R.quiz || R.quiz.lessonId !== lesson.id) {
      R.quiz = { lessonId: lesson.id, step: 0, answers: lesson.quiz.map(function () { return null }), finished: false }
    }
    if (!R.exercise || R.exercise.lessonId !== lesson.id) {
      R.exercise = { lessonId: lesson.id, selected: null, checked: false }
    }

    var blocksHtml = lesson.blocks.map(function (b) { return renderBlock(b) }).join('')

    var exerciseSection = lesson.exercise
      ? (
        '<section class="exercise">' +
          '<h2>✨ Задание кодера</h2>' +
          '<p class="sub">Вставь пропущенное слово в код. ' +
            (S.exerciseDone.indexOf(lesson.id) !== -1
              ? 'Ты уже решал — но тренировка не помешает!'
              : 'За верное решение: +15 XP') + '</p>' +
          '<div id="exercise-box">' + renderExerciseBox(lesson) + '</div>' +
        '</section>'
      )
      : ''

    var result = R.result
    var resultHtml = ''
    if (result && result.lessonId === lesson.id) {
      var res = result.data
      var xpChips = ''
      if (res.xpLesson > 0) xpChips += xpChip('+' + res.xpLesson + ' XP за занятие')
      if (res.xpQuiz > 0) xpChips += xpChip('+' + res.xpQuiz + ' XP за ответы')
      if (res.xpPerfect > 0) xpChips += xpChip('+' + res.xpPerfect + ' XP за идеальный результат')
      if (res.xpBadges > 0) xpChips += xpChip('+' + res.xpBadges + ' XP за ачивки')

      var badgesHtml = res.newBadges.map(function (id) {
        var a = getAchievement(id)
        if (!a) return ''
        return '<span class="badge-chip animate-pop">' + icon(a.icon) + ' ' + esc(a.title) + '</span>'
      }).join('')

      resultHtml =
        '<section class="result" id="result">' +
          '<img class="animate-pop" src="' + course.mentor.celebrate + '" alt="' + esc(course.mentor.name) + ' празднует твою победу">' +
          '<h2>' + (res.score === 100 ? 'Идеально пройдено!' : 'Занятие пройдено!') + '</h2>' +
          '<p class="score">Результат квиза: ' + res.score + '%</p>' +
          '<div class="xp-chips">' + xpChips + '</div>' +
          '<p class="total">+' + res.xpGained + ' XP</p>' +
          (badgesHtml ? '<div class="badge-chips">' + badgesHtml + '</div>' : '') +
          '<div class="result-actions">' +
            (next
              ? '<button class="btn btn-lg" data-action="lesson-next" data-lesson="' + next.id + '">Следующее занятие →</button>'
              : '<button class="btn btn-lg" data-action="nav" data-view="map">🏅 ' + (course.tracks.length > 1 ? 'Путь пройден!' : 'Академия пройдена!') + '</button>') +
            '<button class="btn btn-lg btn-outline" data-action="nav" data-view="map">На карту</button>' +
          '</div>' +
        '</section>'
    }

    return (
      '<article class="view view-anim">' +
        '<div class="lesson-top">' +
          '<button class="back-btn" data-action="nav" data-view="map">← Карта</button>' +
          '<div class="lesson-chips">' +
            '<span class="chip mod-chip c-' + lesson.moduleColor + '">' + icon(lessonModule ? lessonModule.icon : 'rocket') + ' ' + esc(lesson.moduleTitle) + '</span>' +
            (course.tracks.length > 1 ? '<span class="chip">' + esc(lesson.trackTitle) + '</span>' : '') +
            (wasCompleted && !(result && result.lessonId === lesson.id)
              ? '<span class="chip chip-ok">✅ Пройдено' + (bestScore !== undefined ? ' · ' + bestScore + '%' : '') + '</span>'
              : '') +
          '</div>' +
          '<h1 class="lesson-title">' + esc(lesson.title) + '</h1>' +
          '<p class="lesson-subtitle">' + esc(lesson.subtitle) + '</p>' +
          '<div class="lesson-meta">' +
            '<span>⏱ ' + lesson.durationMin + ' мин</span>' +
            '<span class="xp">⚡ +' + lesson.xp + ' XP</span>' +
            '<span>📖 Занятие ' + (lessonIndex + 1) + ' из ' + trackLessons.length + '</span>' +
          '</div>' +
          (wasCompleted && !(result && result.lessonId === lesson.id)
            ? '<div class="notice">Ты уже проходил это занятие. Квиз можно пройти ещё раз — сохранится лучший результат!</div>'
            : '') +
        '</div>' +

        '<div class="blocks">' + blocksHtml + '</div>' +
        exerciseSection +

        '<section class="card quiz" style="margin-top:2rem">' +
          '<h2>📋 Проверь себя</h2>' +
          '<p class="sub">' + lesson.quiz.length + ' вопроса. За каждый верный ответ — +10 XP.</p>' +
          '<div id="quiz-box">' + renderQuizBox(lesson) + '</div>' +
        '</section>' +

        resultHtml +
      '</article>'
    )
  }

  function xpChip(text) {
    return '<span class="xp-chip">' + esc(text) + '</span>'
  }

  /* ---------- Рендер: награды ---------- */

  function renderAchievements() {
    var level = getLevelInfo(S.xp)
    var perfects = 0
    for (var k in S.scores) if (S.scores[k] === 100) perfects++
    var allDone = S.completed.length >= ALL_LESSONS.length

    var courseChips = COURSES.map(function (c) {
      var done = c.lessons.filter(function (l) { return S.completed.indexOf(l.id) !== -1 }).length
      var finished = done === c.lessons.length && c.lessons.length > 0
      return '<span class="chip ' + (finished ? 'chip-ok' : '') + '">' + icon(c.icon) + ' ' + esc(c.title) + ': ' + done + '/' + c.lessons.length + '</span>'
    }).join('')

    var stats = [
      ['📖', S.completed.length + '/' + ALL_LESSONS.length, 'занятий пройдено'],
      ['⭐', String(perfects), 'квизов без ошибок'],
      ['🔥', String(S.streak), 'дней подряд'],
      ['🏅', S.badges.length + '/' + ACHIEVEMENTS.length, 'ачивок открыто']
    ]

    var badges = ACHIEVEMENTS.map(function (a) {
      var unlocked = S.badges.indexOf(a.id) !== -1
      return (
        '<div class="card badge-card ' + (unlocked ? 'unlocked' : 'locked') + '">' +
          '<span class="bubble">' + (unlocked ? icon(a.icon) : '🔒') + '</span>' +
          '<div><b>' + esc(a.title) + '<span class="xp">+' + a.xpBonus + ' XP</span></b>' +
          '<p>' + esc(a.description) + '</p></div>' +
        '</div>'
      )
    }).join('')

    return (
      '<div class="view view-anim">' +
        '<div>' +
          '<h1 style="font-size:1.8rem;font-weight:900;margin:0">Дневник достижений</h1>' +
          '<p class="muted" style="font-weight:700;margin:0.3rem 0 0">Здесь виден весь твой путь по всем трём академиям, ' + esc(S.userName) + '. Горжись каждой строчкой!</p>' +
        '</div>' +

        '<section class="card ach-level">' +
          '<img class="float" src="images/mascot-hero.png" alt="Дроидик — твой робот-наставник">' +
          '<div class="body">' +
            '<p class="eyebrow" style="margin:0">Уровень ' + level.level + '</p>' +
            '<h2>' + esc(level.title) + '</h2>' +
            '<div class="xp-row"><span>' + S.xp + ' XP</span>' +
              (level.nextXp
                ? '<span class="next">до «' + esc(getLevelInfo(level.nextXp).title) + '» — ' + level.toNext + ' XP</span>'
                : '<span class="max">максимальный уровень!</span>') +
            '</div>' +
            '<div class="progress"><i style="width:' + level.progressPct + '%"></i></div>' +
            '<div class="course-chips">' + courseChips + '</div>' +
            (allDone ? '<div style="margin-top:0.8rem"><span class="chip chip-amber">🏅 Все академии пройдены — ты легенда КодоГрада!</span></div>' : '') +
          '</div>' +
        '</section>' +

        '<section class="stat-grid">' +
          stats.map(function (s) {
            return '<div class="card stat-tile"><span class="ico">' + s[0] + '</span><b>' + esc(s[1]) + '</b><span>' + esc(s[2]) + '</span></div>'
          }).join('') +
        '</section>' +

        '<section>' +
          '<h2 class="section-title">Коллекция ачивок</h2>' +
          '<div class="badges-grid">' + badges + '</div>' +
        '</section>' +

        '<section class="reset-card">' +
          '<h3>Начать заново</h3>' +
          '<p>Сотрёт весь прогресс во всех академиях: XP, ачивки и открытые занятия. Пригодится, если играть будет другой ребёнок.</p>' +
          '<button class="btn btn-danger" data-action="reset">🔄 Сбросить прогресс</button>' +
        '</section>' +
      '</div>'
    )
  }

  /* ---------- Главный рендер ---------- */

  var lastRenderKey = null

  function render() {
    renderHeader()
    renderFooter()

    var main = document.getElementById('app-main')
    if (!main) return

    var key = R.view + (R.view === 'lesson' ? ':' + R.lessonId : '')
    var scrollToTop = key !== lastRenderKey
    lastRenderKey = key

    var html = ''
    if (R.view === 'hero') html = renderHero()
    else if (R.view === 'academy') html = renderAcademy()
    else if (R.view === 'map') html = renderMap()
    else if (R.view === 'lesson') html = renderLesson()
    else if (R.view === 'achievements') html = renderAchievements()

    main.innerHTML = html

    /* Тема академии — акцентный цвет */
    if (R.view === 'map' || R.view === 'lesson') {
      var lesson = R.view === 'lesson' ? findLesson(R.lessonId) : null
      var cid = lesson ? lesson.courseId : S.activeCourse
      document.body.setAttribute('data-course', cid)
    } else {
      document.body.removeAttribute('data-course')
    }

    if (scrollToTop) window.scrollTo(0, 0)
  }

  /* ---------- Действия ---------- */

  function openLesson(id) {
    var lesson = findLesson(id)
    if (!lesson) return
    R.lessonId = id
    R.quiz = null
    R.exercise = null
    R.result = null
    R.view = 'lesson'
    S.activeCourse = lesson.courseId
    saveState()
    render()
  }

  function actions(action, el) {
    switch (action) {
      case 'home':
        R.view = S.started ? 'academy' : 'hero'
        render()
        break

      case 'nav': {
        var view = el.getAttribute('data-view')
        if (view === 'map' && !getCourse(S.activeCourse)) view = 'academy'
        R.view = view
        R.result = null
        render()
        break
      }

      case 'theme': {
        var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'
        document.documentElement.setAttribute('data-theme', cur)
        try { localStorage.setItem(THEME_KEY, cur) } catch (e) { /* пусто */ }
        renderHeader()
        break
      }

      case 'install': {
        if (deferredPrompt) {
          deferredPrompt.prompt()
          deferredPrompt.userChoice.then(function () { deferredPrompt = null; renderHeader() })
        } else {
          openDialog('ios-dialog')
        }
        break
      }

      case 'start': {
        if (S.started) { R.view = 'academy'; render() }
        else openDialog('name-dialog')
        break
      }

      case 'start-confirm': {
        var input = document.getElementById('name-input')
        var name = input ? input.value.trim().slice(0, 24) : ''
        S.started = true
        S.userName = name || 'друг'
        saveState()
        closeDialog('name-dialog')
        R.view = 'academy'
        render()
        toast('Поехали, ' + S.userName + '!', 'Выбирай академию — и вперёд.', true)
        break
      }

      case 'start-skip': {
        S.started = true
        S.userName = 'друг'
        saveState()
        closeDialog('name-dialog')
        R.view = 'academy'
        render()
        break
      }

      case 'open-course': {
        var cid = el.getAttribute('data-course')
        var course = getCourse(cid)
        if (course) {
          S.activeCourse = course.id
          R.trackId = null
          saveState()
          R.view = 'map'
          render()
        }
        break
      }

      case 'open-track': {
        R.trackId = el.getAttribute('data-track')
        render()
        break
      }

      case 'open-lesson': {
        var lid = el.getAttribute('data-lesson')
        if (!isUnlocked(lid)) {
          toast('Сначала заверши предыдущее занятие', 'Путь открывается по порядку — как уровни в игре.')
          return
        }
        openLesson(lid)
        break
      }

      case 'lesson-next': {
        openLesson(el.getAttribute('data-lesson'))
        break
      }

      case 'answer': {
        var lesson = R.lessonId ? findLesson(R.lessonId) : null
        if (!lesson || !R.quiz || R.quiz.answers[R.quiz.step] !== null) return
        R.quiz.answers[R.quiz.step] = parseInt(el.getAttribute('data-idx'), 10)
        updateBox('quiz-box', renderQuizBox(lesson))
        break
      }

      case 'quiz-next': {
        var l2 = R.lessonId ? findLesson(R.lessonId) : null
        if (!l2 || !R.quiz) return
        if (R.quiz.step + 1 < l2.quiz.length) {
          R.quiz.step++
          updateBox('quiz-box', renderQuizBox(l2))
        } else {
          /* Квиз завершён — начислить XP */
          var correct = 0
          l2.quiz.forEach(function (qq, i) { if (R.quiz.answers[i] === qq.correctIndex) correct++ })
          var res = completeLesson(l2.id, correct, l2.quiz.length)
          if (res) {
            R.quiz.finished = true
            R.result = { lessonId: l2.id, data: res }
            burstConfetti(res.score === 100 ? 130 : 80)
            res.newBadges.forEach(function (b) {
              var a = getAchievement(b)
              if (a) toast('Новая ачивка: «' + a.title + '»', '+' + a.xpBonus + ' XP', true)
            })
            render()
            var resultEl = document.getElementById('result')
            if (resultEl) setTimeout(function () {
              resultEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }, 80)
          } else {
            updateBox('quiz-box', renderQuizBox(l2))
          }
        }
        break
      }

      case 'quiz-retake': {
        var l3 = R.lessonId ? findLesson(R.lessonId) : null
        if (!l3) return
        R.quiz = { lessonId: l3.id, step: 0, answers: l3.quiz.map(function () { return null }), finished: false }
        R.result = null
        render()
        var quizEl = document.getElementById('quiz-box')
        if (quizEl) setTimeout(function () {
          quizEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 60)
        break
      }

      case 'ex-pick': {
        var l4 = R.lessonId ? findLesson(R.lessonId) : null
        if (!l4 || !R.exercise || R.exercise.checked) return
        R.exercise.selected = parseInt(el.getAttribute('data-idx'), 10)
        updateBox('exercise-box', renderExerciseBox(l4))
        break
      }

      case 'ex-check': {
        var l5 = R.lessonId ? findLesson(R.lessonId) : null
        if (!l5 || !R.exercise || R.exercise.selected === null) return
        R.exercise.checked = true
        if (R.exercise.selected === l5.exercise.correctIndex) {
          var gained = solveExercise(l5.id)
          burstConfetti(40)
          if (gained > 0) toast('Упражнение решено: +' + gained + ' XP', '', true)
        }
        updateBox('exercise-box', renderExerciseBox(l5))
        break
      }

      case 'ex-retry': {
        var l6 = R.lessonId ? findLesson(R.lessonId) : null
        if (!l6) return
        R.exercise = { lessonId: l6.id, selected: null, checked: false }
        updateBox('exercise-box', renderExerciseBox(l6))
        break
      }

      case 'copy-code': {
        var uid = el.getAttribute('data-copy')
        var text = codeCopies[uid]
        if (text && navigator.clipboard) {
          navigator.clipboard.writeText(text).then(function () {
            el.textContent = 'Скопировано ✓'
            setTimeout(function () { el.textContent = 'Копировать' }, 1600)
          }).catch(function () { /* пусто */ })
        }
        break
      }

      case 'reset': {
        openDialog('reset-dialog')
        break
      }

      case 'reset-confirm': {
        resetProgress()
        closeDialog('reset-dialog')
        render()
        toast('Прогресс сброшен', 'Готов начать приключение заново!')
        break
      }

      case 'dlg-close': {
        closeDialog(el.getAttribute('data-dlg'))
        break
      }
    }
  }

  function updateBox(id, html) {
    var box = document.getElementById(id)
    if (box) box.innerHTML = html
  }

  /* ---------- Диалоги ---------- */

  function openDialog(id) {
    var dlg = document.getElementById(id)
    if (!dlg || typeof dlg.showModal !== 'function') return
    dlg.showModal()
    var input = dlg.querySelector('input')
    if (input) setTimeout(function () { input.focus() }, 50)
  }

  function closeDialog(id) {
    var dlg = document.getElementById(id)
    if (dlg && dlg.open) dlg.close()
  }

  /* ---------- PWA ---------- */

  function initPwa() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {
          /* регистрация не удалась — приложение всё равно работает */
        })
      })
    }

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault()
      deferredPrompt = e
      renderHeader()
    })

    window.addEventListener('appinstalled', function () {
      deferredPrompt = null
      var bonus = markPwaInstalled()
      if (bonus > 0) {
        toast('Приложение установлено!', 'Ачивка «Новосёл»: +' + bonus + ' XP', true)
        render()
      }
      renderHeader()
    })
  }

  /* ---------- События ---------- */

  function initEvents() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-action]')
      if (!el) return
      var action = el.getAttribute('data-action')
      if (action) actions(action, el)
    })

    /* Enter в поле имени запускает приключение */
    var nameInput = document.getElementById('name-input')
    if (nameInput) {
      nameInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') actions('start-confirm', nameInput)
      })
    }
  }

  /* ---------- Запуск ---------- */

  function init() {
    render()
    initEvents()
    initPwa()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
  } else {
    init()
  }
})()
