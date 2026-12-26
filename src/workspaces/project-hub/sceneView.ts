/**
 * Which scenes Storyboard and Filming show when the Project page opens. Whole script ("all") unless the person last picked one scene
 * and the project remembers it: before, every opening fell back to the Scene Wall's selected scene, so a project always opened on Sc 1 (APP-1101).
 */
export const initialSceneView = (storedSceneNumber: unknown): 'selected' | 'all' => (typeof storedSceneNumber === 'number' && Number.isFinite(storedSceneNumber) ? 'selected' : 'all');
