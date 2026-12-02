/**
 * From a lesson to the Code Lab: a lesson's examples go into one project per lesson (each
 * example as a file), and its practice exercise gets a project of its own.
 */
import { useCallback } from "react";
import { useDispatch } from "react-redux";
import { navigate } from "../../lib/route";
import type { AppDispatch } from "../../store";
import type { LessonLanguage } from "../learning/learningApi";
import { codeLabApi, useCreateProjectMutation, useGetExerciseMutation, useUpdateProjectMutation, type CodeProject, type ProjectSummary } from "./codeLabApi";
import { addSnippet, rememberOpenFile } from "./files";

function go(id: string, path: string) {
  rememberOpenFile(id, path);
  navigate({ name: "learn", code: id });
}

export function useLessonCodeLab({ major, topic, title, language }: { major: string; topic: string; title: string; language: LessonLanguage }) {
  const dispatch = useDispatch<AppDispatch>();
  const [create] = useCreateProjectMutation();
  const [update] = useUpdateProjectMutation();
  const [getExercise] = useGetExerciseMutation();

  const projectsForLesson = useCallback(async (): Promise<ProjectSummary[]> => {
    const sub = dispatch(codeLabApi.endpoints.listProjects.initiate({ major, topic }, { forceRefetch: true }));
    try {
      return await sub.unwrap();
    } finally {
      sub.unsubscribe();
    }
  }, [dispatch, major, topic]);

  const fetchProject = useCallback(async (id: string): Promise<CodeProject> => {
    const sub = dispatch(codeLabApi.endpoints.getProject.initiate(id, { forceRefetch: true }));
    try {
      return await sub.unwrap();
    } finally {
      sub.unsubscribe();
    }
  }, [dispatch]);

  /** Opens a code example from the lesson in the lesson's project (made the first time). */
  const openExample = useCallback(async (language: string, code: string) => {
    const existing = (await projectsForLesson()).find((p) => !p.has_exercise);
    if (existing) {
      const project = await fetchProject(existing.id);
      const next = addSnippet(project.files, language, code);
      if (next.files !== project.files) await update({ id: project.id, files: next.files }).unwrap();
      go(project.id, next.path);
      return;
    }
    const { files, path } = addSnippet([], language, code);
    const project = await create({ title, major, topic, files }).unwrap();
    go(project.id, path);
  }, [projectsForLesson, fetchProject, update, create, title, major, topic]);

  /** Opens the lesson's exercise (written the first time); "none" when the lesson has nothing to code. */
  const openPractice = useCallback(async (): Promise<"opened" | "none"> => {
    const existing = (await projectsForLesson()).find((p) => p.has_exercise);
    if (existing) {
      navigate({ name: "learn", code: existing.id });
      return "opened";
    }
    const { exercise } = await getExercise({ major, topic, language }).unwrap();
    if (!exercise) return "none";
    const entry = exercise.language === "python" ? "main.py" : "main.js";
    const starter = exercise.starter.endsWith("\n") ? exercise.starter : `${exercise.starter}\n`;
    const project = await create({ title: exercise.title, major, topic, exercise, files: [{ path: entry, content: starter }] }).unwrap();
    go(project.id, entry);
    return "opened";
  }, [projectsForLesson, getExercise, create, major, topic, language]);

  return { openExample, openPractice };
}
