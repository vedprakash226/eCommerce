import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type SupportedAssuranceLevel = "aal1" | "aal2";

@Injectable()
export class MfaPolicyService {
  private readonly supabase: SupabaseClient;

  constructor(config: ConfigService) {
    const url = config.get<string>("SUPABASE_URL");
    const anonKey = config.get<string>("SUPABASE_ANON_KEY");
    if (!url || !anonKey) {
      throw new InternalServerErrorException("Supabase MFA policy is not configured");
    }

    this.supabase = createClient(url, anonKey, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false
      }
    });
  }

  async getNextLevel(accessToken: string): Promise<SupportedAssuranceLevel> {
    try {
      const { data, error } = await this.supabase.auth.mfa.getAuthenticatorAssuranceLevel(accessToken);
      const nextLevel = data?.nextLevel;
      if (error) {
        throw new ServiceUnavailableException("Authenticator policy could not be verified");
      }
      if (nextLevel === "aal1") return "aal1";
      if (nextLevel === "aal2") return "aal2";
      if (data && data.currentLevel === null && nextLevel === null) return "aal1";
      throw new ServiceUnavailableException("Authenticator policy could not be verified");
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException("Authenticator policy could not be verified");
    }
  }
}
