// « ; wv) » : navigateur intégré à une application Android, quelle qu'elle soit.
const IN_APP = /Instagram|TikTok|musical_ly|BytedanceWebview|FBA[NV]|; wv\)/i

/** Google refuse la connexion dans le navigateur intégré à Instagram, TikTok ou Facebook. */
export const isInAppBrowser = (userAgent: string) => IN_APP.test(userAgent)
