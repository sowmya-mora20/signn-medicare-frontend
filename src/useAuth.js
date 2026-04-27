// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import { useContext } from "react";
import { AuthContext } from "./authContextCore";

export function useAuth() {
  return useContext(AuthContext);
}
