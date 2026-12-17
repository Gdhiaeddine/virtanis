with open('src/provision/provision.service.ts', 'r') as f:
    lines = f.readlines()

new_lines = []
i = 0
while i < len(lines):
    line = lines[i]
    if 'private async getHostingProviderId(): Promise<number> {' in line:
        new_lines.append('  private async getHostingProviderId(): Promise<number> {\n')
        new_lines.append("    const providers = await this.prisma.orm.HostingProvider.where({\n")
        new_lines.append("      connectionStatus: 'Online',\n")
        new_lines.append('    }).all();\n')
        new_lines.append("    const hostingProviders = providers.filter(p => p.type === 'Web Hosting Panel' || p.type === 'Shared Web');\n")
        new_lines.append('    return hostingProviders[0]?.id ?? 1;\n')
        new_lines.append('  }\n')
        while i < len(lines) and '  }' not in lines[i]:
            i += 1
        i += 1
        continue
    elif 'private async getVpsProviderId(): Promise<number> {' in line:
        new_lines.append('  private async getVpsProviderId(): Promise<number> {\n')
        new_lines.append("    const providers = await this.prisma.orm.HostingProvider.where({\n")
        new_lines.append("      connectionStatus: 'Online',\n")
        new_lines.append('    }).all();\n')
        new_lines.append("    const vpsProviders = providers.filter(p => p.type === 'KVM / Cloud' || p.type === 'VPS');\n")
        new_lines.append('    return vpsProviders[0]?.id ?? 1;\n')
        new_lines.append('  }\n')
        while i < len(lines) and '  }' not in lines[i]:
            i += 1
        i += 1
        continue
    elif 'private async getDnsProviderId(): Promise<number> {' in line:
        new_lines.append('  private async getDnsProviderId(): Promise<number> {\n')
        new_lines.append("    const providers = await this.prisma.orm.HostingProvider.where({\n")
        new_lines.append("      connectionStatus: 'Online',\n")
        new_lines.append('    }).all();\n')
        new_lines.append("    const dnsProviders = providers.filter(p => p.type === 'Domain Registrar' || p.type === 'DNS');\n")
        new_lines.append('    return dnsProviders[0]?.id ?? 1;\n')
        new_lines.append('  }\n')
        while i < len(lines) and '  }' not in lines[i]:
            i += 1
        i += 1
        continue
    else:
        new_lines.append(line)
        i += 1

with open('src/provision/provision.service.ts', 'w') as f:
    f.writelines(new_lines)
print('Done')