'use strict';
// Operator command. Creating a container is explicit; never takes student DB settings as fallback.
const { CosmosClient } = require('@azure/cosmos');
const { REPORT_TTL } = require('./src/functions/shared/bugReportCore');
(async () => {
    const args = process.argv.slice(2);
    const apply = args[0] === '--apply', database = args[1], container = args[2];
    if (args.length !== 3 || !['--check', '--apply'].includes(args[0]) ||
        !database || !/^banban_bug_reports(?:_preview|_test)?$/.test(container || '') ||
        database !== process.env.BANBAN_RPT_COSMOS_DB || container !== process.env.BANBAN_RPT_COSMOS_CONTAINER) {
        throw new Error('Usage: node api/setup_bug_reports.cjs --check|--apply <configured report database> <configured report container>');
    }
    const endpoint = process.env.BANBAN_RPT_COSMOS_ENDPOINT, key = process.env.BANBAN_RPT_COSMOS_KEY;
    if (!endpoint || !key) throw new Error('Missing dedicated report storage settings');
    const db = new CosmosClient({ endpoint, key }).database(database);
    if (apply) {
        const offer = await db.readOffer();
        if (!offer.resource) throw new Error('Use an existing database with shared throughput; no throughput will be provisioned');
        await db.containers.createIfNotExists({ id: container, partitionKey: { paths: ['/pk'] }, defaultTtl: REPORT_TTL,
            indexingPolicy: { indexingMode: 'consistent', automatic: true,
                includedPaths: [{ path: '/kind/?' }, { path: '/sortKey/?' }], excludedPaths: [{ path: '/*' }] } });
    }
    const { resource: meta } = await db.container(container).read();
    if (!meta || meta.defaultTtl !== REPORT_TTL || meta.partitionKey?.paths?.[0] !== '/pk') {
        throw new Error('Report container does not match the retention/partition contract');
    }
    console.log('Verified report container: ' + database + '/' + container + ', 14-day automatic expiry');
})().catch(error => { console.error(error.code ? 'Report storage check failed: ' + error.code : error.message); process.exitCode = 1; });
