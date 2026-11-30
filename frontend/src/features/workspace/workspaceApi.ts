import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { API_BASE, authHeaders } from "../../config/api";
import type { ElementsManifest, SaveResult, WorkspaceAsset, WorkspaceContent, WorkspaceFile, WorkspaceFolder } from "./types";

/** Client for /api/workspace (see ./types.ts for the contract). */
export const workspaceApi = createApi({
  reducerPath: "workspaceApi",
  baseQuery: fetchBaseQuery({
    baseUrl: `${API_BASE}/api/workspace`,
    prepareHeaders: (headers) => {
      for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
      return headers;
    },
  }),
  tagTypes: ["Folders", "Files", "File", "Assets"],
  endpoints: (b) => ({
    listFolders: b.query<WorkspaceFolder[], void>({
      query: () => "/folders",
      providesTags: ["Folders"],
    }),
    createFolder: b.mutation<WorkspaceFolder, { name: string }>({
      query: (body) => ({ url: "/folders", method: "POST", body }),
      invalidatesTags: ["Folders"],
    }),
    renameFolder: b.mutation<WorkspaceFolder, { id: string; name: string }>({
      query: ({ id, name }) => ({ url: `/folders/${id}`, method: "PATCH", body: { name } }),
      invalidatesTags: ["Folders"],
    }),
    deleteFolder: b.mutation<{ status: string }, string>({
      query: (id) => ({ url: `/folders/${id}`, method: "DELETE" }),
      invalidatesTags: ["Folders"],
    }),
    listFiles: b.query<WorkspaceFile[], string>({
      query: (folderId) => `/folders/${folderId}/files`,
      providesTags: (_r, _e, folderId) => [{ type: "Files", id: folderId }],
    }),
    listAllFiles: b.query<WorkspaceFile[], void>({
      query: () => "/files",
      providesTags: [{ type: "Files" }],
    }),
    uploadFile: b.mutation<WorkspaceFile, { folderId: string; file: File }>({
      query: ({ folderId, file }) => {
        const body = new FormData();
        body.append("file", file);
        return { url: `/folders/${folderId}/files`, method: "POST", body };
      },
      invalidatesTags: (_r, _e, { folderId }) => [{ type: "Files", id: folderId }, { type: "Files" }, "Folders"],
    }),
    createDocument: b.mutation<WorkspaceFile, { folderId: string; name: string; content: WorkspaceContent }>({
      query: ({ folderId, ...body }) => ({ url: `/folders/${folderId}/documents`, method: "POST", body }),
      invalidatesTags: (_r, _e, { folderId }) => [{ type: "Files", id: folderId }, { type: "Files" }, "Folders"],
    }),
    getFile: b.query<{ file: WorkspaceFile; content: WorkspaceContent | null }, string>({
      query: (id) => `/files/${id}`,
      providesTags: (_r, _e, id) => [{ type: "File", id }],
    }),
    updateFile: b.mutation<WorkspaceFile, { id: string; name?: string; folder_id?: string; training_consent?: boolean }>({
      query: ({ id, ...body }) => ({ url: `/files/${id}`, method: "PATCH", body }),
      // A move changes two folders and the all-files list, so refresh every file list.
      invalidatesTags: (r) => (r ? [{ type: "Files" }, { type: "File", id: r.id }, "Folders"] : []),
    }),
    deleteFile: b.mutation<{ status: string }, { id: string; folderId: string }>({
      query: ({ id }) => ({ url: `/files/${id}`, method: "DELETE" }),
      invalidatesTags: (_r, _e, { folderId }) => [{ type: "Files", id: folderId }, { type: "Files" }, "Folders"],
    }),
    retranscribe: b.mutation<WorkspaceFile, string>({
      query: (id) => ({ url: `/files/${id}/transcribe`, method: "POST" }),
      invalidatesTags: (r, _e, id) => [{ type: "File", id }, { type: "Files" }, ...(r ? [{ type: "Files" as const, id: r.folder_id }] : [])],
    }),
    saveContent: b.mutation<SaveResult, { id: string; content: WorkspaceContent; base_version: number }>({
      query: ({ id, ...body }) => ({ url: `/files/${id}/content`, method: "PUT", body }),
    }),
    exportFile: b.mutation<{ download_url: string; filename: string }, { id: string; format: "docx" | "pdf" | "md" }>({
      query: ({ id, format }) => ({ url: `/files/${id}/export`, method: "POST", body: { format } }),
    }),
    rewrite: b.mutation<{ text: string }, { text: string; instruction?: string }>({
      query: (body) => ({ url: "/ai/rewrite", method: "POST", body }),
    }),
    translate: b.mutation<{ text: string }, { text: string; target: "km" | "en" | "fr" | "zh" }>({
      query: (body) => ({ url: "/ai/translate", method: "POST", body }),
    }),
    /* Pictures for documents */
    getElements: b.query<ElementsManifest, void>({
      query: () => "/elements",
      keepUnusedDataFor: 3600,
    }),
    listAssets: b.query<WorkspaceAsset[], void>({
      query: () => "/assets",
      providesTags: ["Assets"],
    }),
    uploadAsset: b.mutation<WorkspaceAsset, File>({
      query: (file) => {
        const body = new FormData();
        body.append("file", file);
        return { url: "/assets", method: "POST", body };
      },
      invalidatesTags: ["Assets"],
    }),
    deleteAsset: b.mutation<{ status: string }, string>({
      query: (id) => ({ url: `/assets/${id}`, method: "DELETE" }),
      invalidatesTags: ["Assets"],
    }),
  }),
});

export const {
  useListFoldersQuery,
  useCreateFolderMutation,
  useRenameFolderMutation,
  useDeleteFolderMutation,
  useListFilesQuery,
  useListAllFilesQuery,
  useUploadFileMutation,
  useCreateDocumentMutation,
  useGetFileQuery,
  useUpdateFileMutation,
  useDeleteFileMutation,
  useRetranscribeMutation,
  useSaveContentMutation,
  useExportFileMutation,
  useRewriteMutation,
  useTranslateMutation,
  useGetElementsQuery,
  useListAssetsQuery,
  useUploadAssetMutation,
  useDeleteAssetMutation,
} = workspaceApi;

/** The error message to show for a failed workspace request. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const e = err as { status?: unknown; data?: { detail?: unknown } } | undefined;
  const detail = e?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail) && typeof (detail[0] as { msg?: unknown })?.msg === "string") return (detail[0] as { msg: string }).msg;
  return fallback;
}
