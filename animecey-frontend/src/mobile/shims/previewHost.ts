/** Dans l'APK, l'adresse est https://localhost : ce n'est PAS un aperçu de développement. */
export const isPreviewHost = (_host: string) => false;
export const isPublicReadPath = (_path: string) => false;
