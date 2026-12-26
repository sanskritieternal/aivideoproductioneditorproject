import type { ProjectPackageState } from '../../services/projectPackage';

/** The open project as the Script Generator sees it: its name, the parts a package import changes, and a way to write them back. */
export type ProjectLink = {
  name: string;
  state: ProjectPackageState;
  /** The folder the open project is saved in; null or absent when it has none yet. */
  folder?: string | null;
  apply: (next: ProjectPackageState) => void;
  /** After an import: lets the package fill the project's Setup choices it never saved (seconds per clip, picture size, aspect ratio). Absent where the page cannot do it. */
  applySetup?: (pkg: import('../../services/projectPackage.ts').ParsedProjectPackage) => void;
  /**
   * Desktop only (both absent in the web build). `pickFolder` asks for the folder. `createNew` saves and closes the open project
   * through the app's normal path, makes a new empty project with that name in the folder and switches to it. It resolves to the
   * new project's empty state, or null when it could not be made (the app has said why). The page stays where it is.
   */
  pickFolder?: () => Promise<string | null>;
  createNew?: (folder: string, name: string) => Promise<ProjectPackageState | null>;
};
