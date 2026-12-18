export const SERVICE_STATUS_QUERY = `{
    service_status {
        service
        enabled
        error
        type
        source
        database_type
        metrics
    }
}`;
