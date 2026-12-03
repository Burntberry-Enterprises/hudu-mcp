import { HuduClient } from '@wyre-technology/node-hudu';
import { McpServerConfig } from '../types/mcp.js';
import { Logger } from '../utils/logger.js';

export class HuduService {
  private client: HuduClient | null = null;
  private logger: Logger;
  private config: McpServerConfig;
  private initializationPromise: Promise<void> | null = null;

  constructor(config: McpServerConfig, logger: Logger) {
    this.config = config;
    this.logger = logger;
  }

  private async ensureClient(): Promise<HuduClient> {
    if (!this.client) {
      await this.ensureInitialized();
    }
    return this.client!;
  }

  private async ensureInitialized(): Promise<void> {
    if (this.initializationPromise) {
      await this.initializationPromise;
      return;
    }
    if (this.client) return;

    this.initializationPromise = this.initialize();
    await this.initializationPromise;
  }

  private async initialize(): Promise<void> {
    const { baseUrl, apiKey } = this.config.hudu;
    if (!baseUrl || !apiKey) {
      throw new Error('Missing required Hudu credentials: HUDU_BASE_URL and HUDU_API_KEY are required');
    }

    this.logger.info('Initializing Hudu client...');
    this.client = new HuduClient({ baseUrl, apiKey });
    this.logger.info('Hudu client initialized successfully');
  }

  // Companies
  async listCompanies(params?: any): Promise<any[]> {
    const client = await this.ensureClient();
    return client.companies.list(params);
  }

  async getCompany(id: number): Promise<any> {
    const client = await this.ensureClient();
    return client.companies.get(id);
  }

  async createCompany(data: any): Promise<any> {
    const client = await this.ensureClient();
    return client.companies.create(data);
  }

  async updateCompany(id: number, data: any): Promise<any> {
    const client = await this.ensureClient();
    return client.companies.update(id, data);
  }

  async deleteCompany(id: number): Promise<void> {
    const client = await this.ensureClient();
    await client.companies.delete(id);
  }

  async archiveCompany(id: number): Promise<void> {
    const client = await this.ensureClient();
    await client.companies.archive(id);
  }

  async unarchiveCompany(id: number): Promise<void> {
    const client = await this.ensureClient();
    await client.companies.unarchive(id);
  }

  // Assets
  async listAssets(params?: any): Promise<any[]> {
    const client = await this.ensureClient();
    return client.assets.list(params);
  }

  // Hudu scopes every single-asset operation under a company —
  // /api/v1/companies/{company_id}/assets[/{id}] — and only the list endpoint
  // (/api/v1/assets) is global. The vendored SDK's AssetsResource uses the
  // unscoped paths for get/create/update/delete/archive, so they 404. Those
  // calls are issued here instead, through the SDK's authenticated,
  // rate-limited http client.
  private async assetRequest(path: string, options?: any): Promise<any> {
    const client = await this.ensureClient();
    return (client as any).httpClient.request(path, options);
  }

  // The list endpoint accepts ?id=, so an asset's company can be looked up when
  // the caller only knows the asset id. Keeps company_id optional on the tools.
  private async resolveAssetCompanyId(id: number): Promise<number> {
    const client = await this.ensureClient();
    const matches = await client.assets.list({ id } as any);
    const companyId = matches?.[0]?.company_id;
    if (!companyId) {
      throw new Error(`Asset ${id} not found, so its company could not be determined`);
    }
    return companyId;
  }

  // Hudu rejects custom_fields unless it is an array of objects
  // ("custom_fields must be an array of objects (use [ ] not { })"). The tools
  // accept the friendlier single-object form, so wrap it here.
  private static normalizeCustomFields(asset: any): any {
    const fields = asset?.custom_fields;
    if (!fields || Array.isArray(fields)) return asset;
    return { ...asset, custom_fields: [fields] };
  }

  async getAsset(id: number, companyId?: number): Promise<any> {
    const company = companyId ?? (await this.resolveAssetCompanyId(id));
    const response = await this.assetRequest(`/api/v1/companies/${company}/assets/${id}`);
    return response.asset;
  }

  async createAsset(data: any): Promise<any> {
    const { company_id: company, ...asset } = data ?? {};
    if (!company) {
      throw new Error('company_id is required to create an asset');
    }
    const response = await this.assetRequest(`/api/v1/companies/${company}/assets`, {
      method: 'POST',
      body: { asset: HuduService.normalizeCustomFields(asset) }
    });
    return response.asset;
  }

  async updateAsset(id: number, data: any): Promise<any> {
    const { company_id: given, ...asset } = data ?? {};
    const company = given ?? (await this.resolveAssetCompanyId(id));
    const response = await this.assetRequest(`/api/v1/companies/${company}/assets/${id}`, {
      method: 'PUT',
      body: { asset: HuduService.normalizeCustomFields(asset) }
    });
    return response.asset;
  }

  async deleteAsset(id: number, companyId?: number): Promise<void> {
    const company = companyId ?? (await this.resolveAssetCompanyId(id));
    await this.assetRequest(`/api/v1/companies/${company}/assets/${id}`, { method: 'DELETE' });
  }

  async archiveAsset(id: number, companyId?: number): Promise<void> {
    const company = companyId ?? (await this.resolveAssetCompanyId(id));
    await this.assetRequest(`/api/v1/companies/${company}/assets/${id}/archive`, { method: 'PUT' });
  }

  // Asset Layouts
  async listAssetLayouts(params?: any): Promise<any[]> {
    const client = await this.ensureClient();
    return client.assetLayouts.list(params);
  }

  async getAssetLayout(id: number): Promise<any> {
    const client = await this.ensureClient();
    return client.assetLayouts.get(id);
  }

  async createAssetLayout(data: any): Promise<any> {
    const client = await this.ensureClient();
    return client.assetLayouts.create(data);
  }

  async updateAssetLayout(id: number, data: any): Promise<any> {
    const client = await this.ensureClient();
    return client.assetLayouts.update(id, data);
  }

  // Asset Passwords
  async listAssetPasswords(params?: any): Promise<any[]> {
    const client = await this.ensureClient();
    return client.assetPasswords.list(params);
  }

  async getAssetPassword(id: number): Promise<any> {
    const client = await this.ensureClient();
    return client.assetPasswords.get(id);
  }

  async createAssetPassword(data: any): Promise<any> {
    const client = await this.ensureClient();
    return client.assetPasswords.create(data);
  }

  async updateAssetPassword(id: number, data: any): Promise<any> {
    const client = await this.ensureClient();
    return client.assetPasswords.update(id, data);
  }

  async deleteAssetPassword(id: number): Promise<void> {
    const client = await this.ensureClient();
    await client.assetPasswords.delete(id);
  }

  // Articles
  async listArticles(params?: any): Promise<any[]> {
    const client = await this.ensureClient();
    return client.articles.list(params);
  }

  async getArticle(id: number): Promise<any> {
    const client = await this.ensureClient();
    return client.articles.get(id);
  }

  async createArticle(data: any): Promise<any> {
    const client = await this.ensureClient();
    return client.articles.create(data);
  }

  async updateArticle(id: number, data: any): Promise<any> {
    const client = await this.ensureClient();
    return client.articles.update(id, data);
  }

  /** Replace exactly one occurrence of oldText in the article's content. Hudu has no partial update, so this reads, replaces and writes the whole body. */
  async editArticle(id: number, oldText: string, newText: string): Promise<any> {
    if (!oldText) throw new Error('old_text must not be empty');
    const article = await this.getArticle(id);
    const content: string = article?.content ?? '';
    const count = content.split(oldText).length - 1;
    if (count !== 1) throw new Error(`old_text occurs ${count} times in article ${id}; it must occur exactly once`);
    return this.updateArticle(id, { content: content.replace(oldText, () => newText) });
  }

  async deleteArticle(id: number): Promise<void> {
    const client = await this.ensureClient();
    await client.articles.delete(id);
  }

  async archiveArticle(id: number): Promise<void> {
    const client = await this.ensureClient();
    await client.articles.archive(id);
  }

  // Websites
  async listWebsites(params?: any): Promise<any[]> {
    const client = await this.ensureClient();
    return client.websites.list(params);
  }

  async getWebsite(id: number): Promise<any> {
    const client = await this.ensureClient();
    return client.websites.get(id);
  }

  async createWebsite(data: any): Promise<any> {
    const client = await this.ensureClient();
    return client.websites.create(data);
  }

  async updateWebsite(id: number, data: any): Promise<any> {
    const client = await this.ensureClient();
    return client.websites.update(id, data);
  }

  async deleteWebsite(id: number): Promise<void> {
    const client = await this.ensureClient();
    await client.websites.delete(id);
  }

  // Folders
  async listFolders(params?: any): Promise<any[]> {
    const client = await this.ensureClient();
    return client.folders.list(params);
  }

  // Procedures
  async listProcedures(params?: any): Promise<any[]> {
    const client = await this.ensureClient();
    return client.procedures.list(params);
  }

  // Activity Logs
  async listActivityLogs(params?: any): Promise<any[]> {
    const client = await this.ensureClient();
    return client.activityLogs.list(params);
  }

  // Relations
  async listRelations(params?: any): Promise<any[]> {
    const client = await this.ensureClient();
    return client.relations.list(params);
  }

  // Magic Dash
  async listMagicDash(params?: any): Promise<any[]> {
    const client = await this.ensureClient();
    return client.magicDash.list(params);
  }

  /**
   * Reinitialize the Hudu client with new credentials.
   * Used in gateway mode where credentials come from request headers.
   */
  updateCredentials(baseUrl: string, apiKey: string): void {
    this.client = new HuduClient({ baseUrl, apiKey });
    this.initializationPromise = null;
    this.logger.debug('Hudu client reinitialized with new credentials');
  }

  // Test connection
  async testConnection(): Promise<boolean> {
    try {
      const client = await this.ensureClient();
      await client.companies.list({ page: 1, page_size: 1 });
      return true;
    } catch {
      return false;
    }
  }
}
