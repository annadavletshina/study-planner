/* Starting shapes for new projects. Everything they create can be edited afterwards. */
P.templates = (function () {
  const { lines } = P.util;

  const T = {
    revision: {
      label: 'Revision module',
      hint: 'Three stages: content, then example problems, then past papers.',
      space: 'study', type: 'module',
      stages: ['Content', 'Example problems', 'Past papers'],
      fields: ['topics', 'papers', 'moodle'],
      build(proj, o, add) {
        const topics = lines(o.topics);
        (topics.length ? topics : ['Topic 1', 'Topic 2', 'Topic 3']).forEach(t => add({ title: t, stage: 'Content' }));
        add({ title: 'Problem sheets', stage: 'Example problems' });
        add({ title: 'Worked examples from lectures', stage: 'Example problems' });
        const papers = lines(o.papers);
        (papers.length ? papers : ['2024 paper', '2023 paper', '2022 paper']).forEach(t => add({ title: t, stage: 'Past papers' }));
      }
    },
    lab: {
      label: 'Lab report',
      hint: 'A checklist from data analysis to submit. Submit is due on the deadline.',
      space: 'study', type: 'assignment', stages: [], fields: ['moodle'],
      build(proj, o, add) {
        ['Data analysis', 'Figures and tables', 'Introduction', 'Method', 'Results', 'Discussion',
         'Abstract', 'References', 'Proofread'].forEach(t => add({ title: t }));
        add({ title: 'Submit', due: proj.deadline });
      }
    },
    coding: {
      label: 'Coding assignment',
      hint: 'Spec, plan, implement in parts, test, write up, submit.',
      space: 'study', type: 'assignment', stages: [], fields: ['moodle'],
      build(proj, o, add) {
        add({ title: 'Read the spec' });
        add({ title: 'Plan the structure' });
        const impl = add({ title: 'Implement' });
        ['Part 1', 'Part 2', 'Part 3'].forEach(t => add({ title: t, parentId: impl.id }));
        ['Test', 'Comment and tidy', 'Write-up'].forEach(t => add({ title: t }));
        add({ title: 'Submit', due: proj.deadline });
      }
    },
    work: {
      label: 'Work project',
      hint: 'A home for work tasks and deadlines. Add tasks with due dates and notes.',
      space: 'work', type: 'work', stages: [], fields: [],
      build() {}
    },
    blank: {
      label: 'Blank project',
      hint: 'Start empty.',
      space: 'study', type: 'assignment', stages: [], fields: ['moodle'],
      build() {}
    }
  };

  /** Create a project from a template and its form answers. */
  function create(key, o) {
    const tpl = T[key];
    const st = P.store;
    const fields = {
      name: o.name.trim(), code: (o.code || '').trim(), space: o.space || tpl.space, type: tpl.type,
      deadline: o.deadline || null, stages: tpl.stages.slice()
    };
    if (o.color) fields.color = o.color;
    const proj = st.addProject(fields);
    if (o.moodle) proj.resources.push({ id: P.util.uid(), label: 'Moodle page', url: P.util.safeUrl(o.moodle) });
    let n = 0;
    const add = t => st.addTask(Object.assign({ projectId: proj.id, order: n++ }, t));
    tpl.build(proj, o, add);
    st.commit();
    return proj;
  }

  return { T, create };
})();
