// Embedded builds must never register a worker or call the host's API.
export const isToy = import.meta.env.MODE === "toy";
export const isDesktop = import.meta.env.MODE === "desktop";
export const isWeb = !isToy && !isDesktop;
