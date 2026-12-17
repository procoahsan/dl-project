/**
 * Credits shown in the opening and the footer. Fill in only names you have been given; empty lists render nothing.
 */
export type Author = { name: string; regNo?: string };

export const credits: { authors: Author[]; project?: string; course?: string; instructor?: string; note?: string } = {
  project: "Deep learning project",
  authors: [
    { name: "Muhammad Ahsan Nadeem", regNo: "FA26-RAI-019" },
    { name: "Muhammad Arham Amir", regNo: "FA26-RAI-020" },
  ],
};
