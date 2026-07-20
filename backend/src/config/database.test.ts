import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockConnect = vi.fn();
const mockDisconnect = vi.fn();

vi.mock('@prisma/client', () => ({
  PrismaClient: vi.fn().mockImplementation(() => ({
    $connect: mockConnect,
    $disconnect: mockDisconnect,
  })),
}));

describe('database module', () => {
  beforeEach(async () => {
    vi.resetModules();
    mockConnect.mockReset();
    mockDisconnect.mockReset();
    mockConnect.mockResolvedValue(undefined);
    mockDisconnect.mockResolvedValue(undefined);
  });

  it('should return a PrismaClient instance from getPrismaClient', async () => {
    const { getPrismaClient } = await import('./database');
    const client = getPrismaClient();
    expect(client).toBeDefined();
    expect(client.$connect).toBeDefined();
    expect(client.$disconnect).toBeDefined();
  });

  it('should return the same instance on multiple calls (singleton)', async () => {
    const { getPrismaClient } = await import('./database');
    const client1 = getPrismaClient();
    const client2 = getPrismaClient();
    expect(client1).toBe(client2);
  });

  it('should connect to the database via connectDatabase', async () => {
    const { connectDatabase } = await import('./database');
    await connectDatabase();
    expect(mockConnect).toHaveBeenCalled();
  });

  it('should throw and log error when connection fails', async () => {
    mockConnect.mockRejectedValue(new Error('Connection refused'));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { connectDatabase } = await import('./database');

    await expect(connectDatabase()).rejects.toThrow('Connection refused');
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('Failed to connect: Connection refused')
    );
    consoleSpy.mockRestore();
  });

  it('should disconnect the client via disconnectDatabase', async () => {
    const { getPrismaClient, disconnectDatabase } = await import('./database');
    // Ensure client is created first
    getPrismaClient();
    await disconnectDatabase();
    expect(mockDisconnect).toHaveBeenCalled();
  });

  it('should register shutdown hooks without throwing', async () => {
    const { registerShutdownHooks } = await import('./database');
    expect(() => registerShutdownHooks()).not.toThrow();
  });
});
