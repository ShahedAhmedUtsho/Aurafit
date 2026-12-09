import type {
  IdParam,
  SetCreateInput,
  SetParams,
  SetUpdateInput,
  WorkoutExerciseAddInput,
  WorkoutExerciseParams,
  WorkoutExercisesReorderInput,
  WorkoutExerciseUpdateInput,
  WorkoutListQuery,
  WorkoutStartInput,
  WorkoutUpdateInput,
} from "@aurafit/shared";
import type { RequestHandler } from "express";
import { getAuthUser } from "../middleware/auth.js";
import * as workouts from "../services/workout.service.js";
import { sendCreated, sendSuccess } from "../utils/response.js";

// Bodies, queries and params below were already parsed by validate() in the routes.

export const startWorkout: RequestHandler = async (req, res) => {
  const { workout, created } = await workouts.startWorkout(
    getAuthUser(req).id,
    req.body as WorkoutStartInput,
  );
  if (created) sendCreated(res, workout, "Workout started");
  else sendSuccess(res, { data: workout, message: "A workout is already in progress" });
};

export const getActiveWorkout: RequestHandler = async (req, res) => {
  sendSuccess(res, { data: await workouts.getActiveWorkout(getAuthUser(req).id) });
};

export const listWorkouts: RequestHandler = async (req, res) => {
  const query = req.query as unknown as WorkoutListQuery;
  const { items, meta } = await workouts.listWorkouts(getAuthUser(req).id, query);
  sendSuccess(res, { data: items, meta });
};

export const getWorkout: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendSuccess(res, { data: await workouts.getWorkout(getAuthUser(req).id, id) });
};

export const updateWorkout: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const input = req.body as WorkoutUpdateInput;
  sendSuccess(res, { data: await workouts.updateWorkout(getAuthUser(req).id, id, input) });
};

export const deleteWorkout: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  await workouts.deleteWorkout(getAuthUser(req).id, id);
  sendSuccess(res, { message: "Workout deleted" });
};

export const finishWorkout: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendSuccess(res, {
    data: await workouts.finishWorkout(getAuthUser(req).id, id),
    message: "Workout finished",
  });
};

export const discardWorkout: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  await workouts.discardWorkout(getAuthUser(req).id, id);
  sendSuccess(res, { message: "Workout discarded" });
};

export const addExercise: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const input = req.body as WorkoutExerciseAddInput;
  sendCreated(res, await workouts.addWorkoutExercise(getAuthUser(req).id, id, input));
};

export const reorderExercises: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const { workoutExerciseIds } = req.body as WorkoutExercisesReorderInput;
  sendSuccess(res, {
    data: await workouts.reorderWorkoutExercises(getAuthUser(req).id, id, workoutExerciseIds),
  });
};

export const updateExercise: RequestHandler = async (req, res) => {
  const { id, workoutExerciseId } = req.params as WorkoutExerciseParams;
  const { notes } = req.body as WorkoutExerciseUpdateInput;
  sendSuccess(res, {
    data: await workouts.updateWorkoutExercise(getAuthUser(req).id, id, workoutExerciseId, notes),
  });
};

export const removeExercise: RequestHandler = async (req, res) => {
  const { id, workoutExerciseId } = req.params as WorkoutExerciseParams;
  await workouts.removeWorkoutExercise(getAuthUser(req).id, id, workoutExerciseId);
  sendSuccess(res, { message: "Exercise removed" });
};

export const addSet: RequestHandler = async (req, res) => {
  const { id, workoutExerciseId } = req.params as WorkoutExerciseParams;
  const input = req.body as SetCreateInput;
  sendCreated(res, await workouts.addSet(getAuthUser(req).id, id, workoutExerciseId, input));
};

export const updateSet: RequestHandler = async (req, res) => {
  const { id, workoutExerciseId, setId } = req.params as SetParams;
  const input = req.body as SetUpdateInput;
  sendSuccess(res, {
    data: await workouts.updateSet(getAuthUser(req).id, id, workoutExerciseId, setId, input),
  });
};

export const deleteSet: RequestHandler = async (req, res) => {
  const { id, workoutExerciseId, setId } = req.params as SetParams;
  await workouts.deleteSet(getAuthUser(req).id, id, workoutExerciseId, setId);
  sendSuccess(res, { message: "Set deleted" });
};
