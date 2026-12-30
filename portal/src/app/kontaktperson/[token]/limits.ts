/**
 * Grenser for den offentlige veiledersiden, per lenke og per IP-adresse, i
 * vinduet attempt-limit bruker (15 minutter). En veileder som leser, bekrefter
 * og laster siden på nytt bruker en håndfull; 30 gir god margin.
 */
export const SUPERVISOR_PAGE_LIMITS = { perAccount: 30, perIp: 60 } as const;
